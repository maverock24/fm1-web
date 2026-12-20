import { describe, expect, it } from 'vitest';
import type { OperatorPatch, Patch } from '../engine/types.ts';
import { PRESETS } from '../engine/presets/index.ts';
import {
  EDIT_KEY,
  SETTINGS_KEY,
  USER_PRESETS_KEY,
  loadState,
  saveState,
} from './persistence.ts';
import type { StorageLike } from './persistence.ts';
import { createStore } from './store.ts';

interface FakeStorage extends StorageLike {
  store: Map<string, string>;
  keys(): string[];
}

function fakeStorage(): FakeStorage {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string): string | null {
      const value = store.get(key);
      return value === undefined ? null : value;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
    keys(): string[] {
      return [...store.keys()];
    },
  };
}

// Literal expected defaults: pinned here on purpose so a change to
// defaultPatch() or defaultSettings() in the engine shows up as a failed test.
function initOp(outputLevel: number): OperatorPatch {
  return {
    r1: 99,
    r2: 99,
    r3: 99,
    r4: 99,
    l1: 99,
    l2: 99,
    l3: 99,
    l4: 0,
    krs: 0,
    velSens: 0,
    keyScaling: 0,
    mode: 'ratio',
    coarse: 1,
    fine: 0,
    detune: 0,
    outputLevel,
  };
}

const EXPECTED_EDIT_DEFAULT: Patch = {
  name: 'INIT VOICE',
  algorithm: 0,
  feedback: 0,
  transpose: 0,
  opEnableMask: 63,
  pitchEnv: { r1: 99, r2: 99, r3: 99, r4: 99, l1: 50, l2: 50, l3: 50, l4: 50 },
  lfo: {
    speed: 35,
    delay: 0,
    pmd: 0,
    amd: 0,
    waveform: 0,
    sync: true,
    keySync: true,
  },
  operators: [
    initOp(0),
    initOp(0),
    initOp(0),
    initOp(0),
    initOp(0),
    initOp(99),
  ],
};

const EXPECTED_SETTINGS_DEFAULT = {
  midiChannel: 'all',
  effectChannel: 1,
  pitchBendRange: 2,
  masterLevel: 0.4,
  arp: { mode: 'off', octave: 1, gate: 50, tempo: 120, swing: false },
  seq: {
    bank: 0,
    steps: Array.from({ length: 16 }, () => ({ note: null, velocity: 100 })),
  },
};

const FIELD: Record<string, 'edit' | 'userPresets' | 'settings'> = {
  [EDIT_KEY]: 'edit',
  [USER_PRESETS_KEY]: 'userPresets',
  [SETTINGS_KEY]: 'settings',
};

function expectedDefault(key: string): unknown {
  if (key === EDIT_KEY) return EXPECTED_EDIT_DEFAULT;
  if (key === USER_PRESETS_KEY) return [];
  return EXPECTED_SETTINGS_DEFAULT;
}

describe('persistence: round-trip', () => {
  it('saves and loads edit, userPresets and settings through a fake storage', () => {
    const store = createStore();
    store.dispatch({ type: 'selectPreset', slot: 3 });
    store.dispatch({
      type: 'editPatch',
      value: { name: 'ROUNDTRIP', feedback: 4 },
    });
    store.dispatch({ type: 'saveUserPreset', slot: 10 });
    store.dispatch({
      type: 'setSettings',
      value: {
        midiChannel: 5,
        effectChannel: 2,
        pitchBendRange: 12,
        masterLevel: 0.6,
      },
    });
    store.dispatch({
      type: 'setArp',
      value: { mode: 'upDown', octave: 2, gate: 70, tempo: 140, swing: true },
    });
    store.dispatch({ type: 'setSeqStep', index: 2, note: 60, velocity: 90 });
    store.dispatch({ type: 'setSeqBank', bank: 1 });

    const storage = fakeStorage();
    saveState(storage, store.getState());

    expect(storage.keys().sort()).toEqual(
      [EDIT_KEY, SETTINGS_KEY, USER_PRESETS_KEY].sort(),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.edit).toEqual(store.getState().edit);
    expect(loaded.state.userPresets).toEqual(store.getState().userPresets);
    expect(loaded.state.settings).toEqual(store.getState().settings);

    // Spot-check literal values from the round trip.
    expect(loaded.state.edit?.name).toBe('ROUNDTRIP');
    expect(loaded.state.edit?.feedback).toBe(4);
    expect(loaded.state.edit?.algorithm).toBe(PRESETS[3].algorithm);
    expect(loaded.state.userPresets).toHaveLength(1);
    expect(loaded.state.userPresets?.[0].slot).toBe(10);
    expect(loaded.state.userPresets?.[0].name).toBe('ROUNDTRIP');
    expect(loaded.state.settings?.midiChannel).toBe(5);
    expect(loaded.state.settings?.effectChannel).toBe(2);
    expect(loaded.state.settings?.pitchBendRange).toBe(12);
    expect(loaded.state.settings?.masterLevel).toBe(0.6);
    expect(loaded.state.settings?.arp.mode).toBe('upDown');
    expect(loaded.state.settings?.arp.swing).toBe(true);
    expect(loaded.state.settings?.seq.bank).toBe(1);
    expect(loaded.state.settings?.seq.steps[2]).toEqual({
      note: 60,
      velocity: 90,
    });
  });

  it('an empty storage loads nothing and warns about nothing', () => {
    const loaded = loadState(fakeStorage());
    expect(loaded.state).toEqual({});
    expect(loaded.warnings).toEqual([]);
  });
});

describe('persistence: corrupt values', () => {
  it.each([EDIT_KEY, USER_PRESETS_KEY, SETTINGS_KEY])(
    'corrupt JSON in %s falls back to defaults with one warning and no throw',
    (key) => {
      const storage = fakeStorage();
      storage.setItem(key, '{"version":1,"data":');

      expect(() => loadState(storage)).not.toThrow();
      const loaded = loadState(storage);

      expect(loaded.warnings).toHaveLength(1);
      expect(loaded.warnings[0]).toContain(key);
      expect(loaded.state[FIELD[key]]).toEqual(expectedDefault(key));
    },
  );

  it('all three keys corrupt at once yields every literal default', () => {
    const storage = fakeStorage();
    storage.setItem(EDIT_KEY, 'not json at all');
    storage.setItem(USER_PRESETS_KEY, '{]');
    storage.setItem(SETTINGS_KEY, '');

    expect(() => loadState(storage)).not.toThrow();
    const loaded = loadState(storage);

    expect(loaded.warnings).toHaveLength(3);
    expect(loaded.state).toEqual({
      edit: EXPECTED_EDIT_DEFAULT,
      userPresets: [],
      settings: EXPECTED_SETTINGS_DEFAULT,
    });
  });

  it('drops malformed user preset entries and keeps the valid ones', () => {
    const storage = fakeStorage();
    storage.setItem(
      USER_PRESETS_KEY,
      JSON.stringify({
        version: 1,
        data: [
          { slot: 1, name: 'GOOD', patch: EXPECTED_EDIT_DEFAULT },
          { slot: 2, name: 'BAD', patch: { name: 'BROKEN' } },
          'garbage',
        ],
      }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(2);
    expect(loaded.state.userPresets).toHaveLength(1);
    expect(loaded.state.userPresets?.[0]).toEqual({
      slot: 1,
      name: 'INIT VOICE',
      patch: EXPECTED_EDIT_DEFAULT,
    });
  });

  it('a non-array user preset value falls back to the empty bank', () => {
    const storage = fakeStorage();
    storage.setItem(
      USER_PRESETS_KEY,
      JSON.stringify({ version: 1, data: { nope: true } }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(1);
    expect(loaded.warnings[0]).toContain(USER_PRESETS_KEY);
    expect(loaded.state.userPresets).toEqual([]);
  });
});

describe('persistence: versions', () => {
  it('ignores unknown version keys without warnings', () => {
    const storage = fakeStorage();
    storage.setItem(
      'fm1web.v2.edit',
      JSON.stringify({ version: 1, data: EXPECTED_EDIT_DEFAULT }),
    );
    storage.setItem('fm1web.v9.settings', 'garbage');

    const loaded = loadState(storage);
    expect(loaded.state).toEqual({});
    expect(loaded.warnings).toEqual([]);
  });

  it('rejects an envelope whose version does not match with a fallback', () => {
    const storage = fakeStorage();
    storage.setItem(
      EDIT_KEY,
      JSON.stringify({ version: 2, data: EXPECTED_EDIT_DEFAULT }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(1);
    expect(loaded.warnings[0]).toContain(EDIT_KEY);
    expect(loaded.state.edit).toEqual(EXPECTED_EDIT_DEFAULT);
  });
});

describe('persistence: clamping on load', () => {
  it('clamps out-of-range stored patch and settings values', () => {
    const storage = fakeStorage();
    const wildOp = {
      r1: 100,
      r2: 100,
      r3: 100,
      r4: 100,
      l1: 100,
      l2: 100,
      l3: 100,
      l4: 100,
      krs: 99,
      velSens: 99,
      keyScaling: 200,
      mode: 'fixed',
      coarse: 500,
      fine: 500,
      detune: 99,
      outputLevel: 500,
    };
    const lowOp = {
      r1: -1,
      r2: 0,
      r3: 0,
      r4: 0,
      l1: -1,
      l2: 0,
      l3: 0,
      l4: 0,
      krs: -5,
      velSens: -5,
      keyScaling: -5,
      mode: 'bogus',
      coarse: -3,
      fine: -3,
      detune: -99,
      outputLevel: -3,
    };
    storage.setItem(
      EDIT_KEY,
      JSON.stringify({
        version: 1,
        data: {
          name: 'ABCDEFGHIJKLMNOP',
          algorithm: 99,
          feedback: 99,
          transpose: -100,
          opEnableMask: 999,
          pitchEnv: {
            r1: -5,
            r2: 200,
            r3: 99,
            r4: 0,
            l1: 150,
            l2: -1,
            l3: 50,
            l4: 50,
          },
          lfo: {
            speed: 200,
            delay: -10,
            pmd: 99,
            amd: 100,
            waveform: 12,
            sync: 1,
            keySync: 0,
          },
          operators: [wildOp, lowOp, initOp(0), initOp(0), initOp(0), initOp(99)],
        },
      }),
    );
    storage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        version: 1,
        data: {
          midiChannel: 99,
          effectChannel: 0,
          pitchBendRange: 99,
          masterLevel: 5,
          arp: {
            mode: 'sideways',
            octave: 9,
            gate: 500,
            tempo: 9999,
            swing: 'yes',
          },
          seq: {
            bank: 9,
            steps: [
              { note: 999, velocity: 500 },
              { note: null, velocity: 0 },
            ],
          },
        },
      }),
    );
    storage.setItem(
      USER_PRESETS_KEY,
      JSON.stringify({
        version: 1,
        data: [{ slot: 999, name: 'SLOT', patch: EXPECTED_EDIT_DEFAULT }],
      }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toEqual([]);

    expect(loaded.state.edit).toEqual({
      name: 'ABCDEFGHIJ',
      algorithm: 31,
      feedback: 7,
      transpose: -24,
      opEnableMask: 63,
      pitchEnv: {
        r1: 0,
        r2: 99,
        r3: 99,
        r4: 0,
        l1: 99,
        l2: 0,
        l3: 50,
        l4: 50,
      },
      lfo: {
        speed: 99,
        delay: 0,
        pmd: 99,
        amd: 99,
        waveform: 5,
        sync: true,
        keySync: false,
      },
      operators: [
        {
          r1: 99,
          r2: 99,
          r3: 99,
          r4: 99,
          l1: 99,
          l2: 99,
          l3: 99,
          l4: 99,
          krs: 7,
          velSens: 7,
          keyScaling: 99,
          mode: 'fixed',
          coarse: 31,
          fine: 99,
          detune: 7,
          outputLevel: 99,
        },
        {
          r1: 0,
          r2: 0,
          r3: 0,
          r4: 0,
          l1: 0,
          l2: 0,
          l3: 0,
          l4: 0,
          krs: 0,
          velSens: 0,
          keyScaling: 0,
          mode: 'ratio',
          coarse: 0,
          fine: 0,
          detune: -7,
          outputLevel: 0,
        },
        initOp(0),
        initOp(0),
        initOp(0),
        initOp(99),
      ],
    });

    expect(loaded.state.settings).toEqual({
      midiChannel: 16,
      effectChannel: 1,
      pitchBendRange: 24,
      masterLevel: 1,
      arp: { mode: 'off', octave: 4, gate: 100, tempo: 600, swing: false },
      seq: {
        bank: 1,
        steps: [
          { note: 127, velocity: 127 },
          { note: null, velocity: 1 },
          ...Array.from({ length: 14 }, () => ({ note: null, velocity: 100 })),
        ],
      },
    });

    expect(loaded.state.userPresets).toEqual([
      { slot: 127, name: 'INIT VOICE', patch: EXPECTED_EDIT_DEFAULT },
    ]);
  });

  it('clamps low stored values up to the minimums', () => {
    const storage = fakeStorage();
    storage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        version: 1,
        data: {
          midiChannel: 0,
          effectChannel: -4,
          pitchBendRange: 0,
          masterLevel: -1,
        },
      }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.settings).toEqual({
      midiChannel: 1,
      effectChannel: 1,
      pitchBendRange: 1,
      masterLevel: 0.1,
      arp: { mode: 'off', octave: 1, gate: 50, tempo: 120, swing: false },
      seq: {
        bank: 0,
        steps: Array.from({ length: 16 }, () => ({ note: null, velocity: 100 })),
      },
    });
  });
});

describe('persistence: storage failures', () => {
  it('saveState never throws when setItem fails', () => {
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded');
      },
      removeItem: () => {},
    };
    const store = createStore();
    expect(() => saveState(storage, store.getState())).not.toThrow();
  });

  it('loadState never throws when getItem fails', () => {
    const storage: StorageLike = {
      getItem: () => {
        throw new Error('storage blocked');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(() => loadState(storage)).not.toThrow();
    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(3);
    expect(loaded.state).toEqual({
      edit: EXPECTED_EDIT_DEFAULT,
      userPresets: [],
      settings: EXPECTED_SETTINGS_DEFAULT,
    });
  });
});
