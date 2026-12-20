import { describe, expect, it } from 'vitest';
import type { OperatorPatch, Patch } from '../engine/types.ts';
import { PRESETS } from '../engine/presets/index.ts';
import { DRUM_KITS } from '../engine/drums.ts';
import {
  EDIT_KEY,
  EFFECTS_KEY,
  KIT_KEY,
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

function restBank(): { note: null; velocity: number }[] {
  return Array.from({ length: 16 }, () => ({ note: null, velocity: 100 }));
}

const EXPECTED_SETTINGS_DEFAULT = {
  midiChannel: 'all',
  effectChannel: 2,
  pitchBendRange: 12,
  masterLevel: 0.4,
  arp: { mode: 'off', octave: 1, gate: 50, tempo: 120, swing: false },
  seq: {
    bank: 0,
    banks: [restBank(), restBank()],
  },
};

const EXPECTED_EFFECTS_DEFAULT = {
  filter: { on: false, type: 'lp', cutoff: 0, q: 1 },
  reverb: { on: false, type: 'room', decay: 0, mix: 0 },
  delay: { on: false, decay: 0, rate: 0, mix: 0 },
  distortion: { on: false, gain: 0, tone: 0, level: 100 },
  chorus: { on: false, freq: 0, depth: 0, mix: 0 },
  phaser: { on: false, freq: 0, depth: 0, mix: 0 },
};

const EXPECTED_KIT_DEFAULT = {
  on: false,
  activeKitId: 'fm-electro',
  padIndex: 0,
  overrides: [],
};

const FIELD: Record<
  string,
  'edit' | 'userPresets' | 'settings' | 'effects' | 'kit'
> = {
  [EDIT_KEY]: 'edit',
  [USER_PRESETS_KEY]: 'userPresets',
  [SETTINGS_KEY]: 'settings',
  [EFFECTS_KEY]: 'effects',
  [KIT_KEY]: 'kit',
};

function expectedDefault(key: string): unknown {
  if (key === EDIT_KEY) return EXPECTED_EDIT_DEFAULT;
  if (key === USER_PRESETS_KEY) return [];
  if (key === EFFECTS_KEY) return EXPECTED_EFFECTS_DEFAULT;
  if (key === KIT_KEY) return EXPECTED_KIT_DEFAULT;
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
    store.dispatch({
      type: 'setEffects',
      value: {
        filter: { on: true, type: 'bp', cutoff: 75, q: 4 },
        reverb: { on: true, type: 'hall', decay: 60, mix: 35 },
        delay: { on: false, decay: 5, rate: 7, mix: 9 },
        distortion: { on: true, gain: 20, tone: 30, level: 40 },
        chorus: { on: false, freq: 1, depth: 2, mix: 3 },
        phaser: { on: false, freq: 4, depth: 5, mix: 6 },
      },
    });
    store.dispatch({
      type: 'setEffect',
      name: 'phaser',
      value: { on: true, depth: 88 },
    });

    const storage = fakeStorage();
    saveState(storage, store.getState());

    expect(storage.keys().sort()).toEqual(
      [EDIT_KEY, EFFECTS_KEY, KIT_KEY, SETTINGS_KEY, USER_PRESETS_KEY].sort(),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.edit).toEqual(store.getState().edit);
    expect(loaded.state.userPresets).toEqual(store.getState().userPresets);
    expect(loaded.state.settings).toEqual(store.getState().settings);
    expect(loaded.state.effects).toEqual(store.getState().effects);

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
    expect(loaded.state.settings?.seq.banks[0][2]).toEqual({
      note: 60,
      velocity: 90,
    });
    expect(loaded.state.settings?.seq.banks[1][2]).toEqual({
      note: null,
      velocity: 100,
    });
    expect(loaded.state.effects?.filter).toEqual({
      on: true,
      type: 'bp',
      cutoff: 75,
      q: 4,
    });
    expect(loaded.state.effects?.reverb.mix).toBe(35);
    expect(loaded.state.effects?.phaser).toEqual({
      on: true,
      freq: 4,
      depth: 88,
      mix: 6,
    });
  });

  it('an empty storage loads only the kit defaults and warns about nothing', () => {
    const loaded = loadState(fakeStorage());
    expect(loaded.state).toEqual({
      kit: EXPECTED_KIT_DEFAULT,
      recordings: [],
    });
    expect(loaded.warnings).toEqual([]);
  });
});

describe('persistence: corrupt values', () => {
  it.each([EDIT_KEY, USER_PRESETS_KEY, SETTINGS_KEY, EFFECTS_KEY, KIT_KEY])(
    'corrupt JSON in %s falls back to defaults with one warning and no throw',
    (key) => {
      const storage = fakeStorage();
      storage.setItem(key, '{"version":1,"data":');

      expect(() => loadState(storage)).not.toThrow();
      const loaded = loadState(storage);

      expect(loaded.warnings).toHaveLength(1);
      expect(loaded.warnings[0]).toContain(key);
      expect(loaded.state[FIELD[key]]).toEqual(expectedDefault(key));
      if (key === KIT_KEY) expect(loaded.state.recordings).toEqual([]);
    },
  );

  it('all five keys corrupt at once yields every literal default', () => {
    const storage = fakeStorage();
    storage.setItem(EDIT_KEY, 'not json at all');
    storage.setItem(USER_PRESETS_KEY, '{]');
    storage.setItem(SETTINGS_KEY, '');
    storage.setItem(EFFECTS_KEY, '{"version":1,"data":');
    storage.setItem(KIT_KEY, '[bad');

    expect(() => loadState(storage)).not.toThrow();
    const loaded = loadState(storage);

    expect(loaded.warnings).toHaveLength(5);
    expect(loaded.state).toEqual({
      edit: EXPECTED_EDIT_DEFAULT,
      userPresets: [],
      settings: EXPECTED_SETTINGS_DEFAULT,
      effects: EXPECTED_EFFECTS_DEFAULT,
      kit: EXPECTED_KIT_DEFAULT,
      recordings: [],
    });
  });

  it('corrupt effects JSON falls back to the silent chain without throwing', () => {
    const storage = fakeStorage();
    storage.setItem(EFFECTS_KEY, '{not json');

    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(1);
    expect(loaded.warnings[0]).toContain(EFFECTS_KEY);
    expect(loaded.state.effects).toEqual(EXPECTED_EFFECTS_DEFAULT);
  });

  it('a non-object effects value falls back to defaults with a warning', () => {
    const storage = fakeStorage();
    storage.setItem(
      EFFECTS_KEY,
      JSON.stringify({ version: 1, data: 'not effects' }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(1);
    expect(loaded.warnings[0]).toContain(EFFECTS_KEY);
    expect(loaded.state.effects).toEqual(EXPECTED_EFFECTS_DEFAULT);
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
    storage.setItem('fm1web.v9.effects', 'garbage');

    const loaded = loadState(storage);
    expect(loaded.state).toEqual({
      kit: EXPECTED_KIT_DEFAULT,
      recordings: [],
    });
    expect(loaded.warnings).toEqual([]);
  });

  it('rejects an envelope whose version does not match with a fallback', () => {
    const storage = fakeStorage();
    storage.setItem(
      EDIT_KEY,
      JSON.stringify({ version: 2, data: EXPECTED_EDIT_DEFAULT }),
    );
    storage.setItem(
      EFFECTS_KEY,
      JSON.stringify({ version: 2, data: EXPECTED_EFFECTS_DEFAULT }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(2);
    expect(loaded.warnings[0]).toContain(EDIT_KEY);
    expect(loaded.warnings[1]).toContain(EFFECTS_KEY);
    expect(loaded.state.edit).toEqual(EXPECTED_EDIT_DEFAULT);
    expect(loaded.state.effects).toEqual(EXPECTED_EFFECTS_DEFAULT);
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
        banks: [
          restBank(),
          [
            { note: 127, velocity: 127 },
            { note: null, velocity: 1 },
            ...Array.from({ length: 14 }, () => ({ note: null, velocity: 100 })),
          ],
        ],
      },
    });

    expect(loaded.state.userPresets).toEqual([
      { slot: 255, name: 'INIT VOICE', patch: EXPECTED_EDIT_DEFAULT },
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
        banks: [restBank(), restBank()],
      },
    });
  });

  it('clamps wild stored effects and fills missing effects from defaults', () => {
    const storage = fakeStorage();
    storage.setItem(
      EFFECTS_KEY,
      JSON.stringify({
        version: 1,
        data: {
          filter: { on: true, type: 'sideways', cutoff: 500, q: 99 },
          reverb: { on: 'yes', type: 'hall', decay: -10, mix: 250 },
          delay: { on: true, decay: 12, rate: 500 },
          distortion: { on: true, gain: -1, tone: 101, level: 55 },
          chorus: { on: false, freq: 999, depth: -5, mix: 42 },
          phaser: 'nonsense',
        },
      }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.effects).toEqual({
      filter: { on: true, type: 'lp', cutoff: 107, q: 10 },
      reverb: { on: false, type: 'hall', decay: 0, mix: 100 },
      delay: { on: true, decay: 12, rate: 100, mix: 0 },
      distortion: { on: true, gain: 0, tone: 100, level: 55 },
      chorus: { on: false, freq: 100, depth: 0, mix: 42 },
      phaser: { on: false, freq: 0, depth: 0, mix: 0 },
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
    expect(loaded.warnings).toHaveLength(5);
    expect(loaded.state).toEqual({
      edit: EXPECTED_EDIT_DEFAULT,
      userPresets: [],
      settings: EXPECTED_SETTINGS_DEFAULT,
      effects: EXPECTED_EFFECTS_DEFAULT,
      kit: EXPECTED_KIT_DEFAULT,
      recordings: [],
    });
  });
});

describe('persistence: kit and recordings', () => {
  const REC = {
    id: 'r1',
    name: 'KICK TAKE',
    sampleRate: 44100,
    durationMs: 200,
    frames: 8820,
  };

  it('round-trips kit state and recording metadata and writes no PCM', () => {
    const store = createStore();
    store.dispatch({ type: 'setKitOn', on: true });
    store.dispatch({ type: 'selectKit', kitId: 'fm-acoustic' });
    store.dispatch({ type: 'selectPad', padIndex: 7 });
    store.dispatch({ type: 'addRecording', recording: REC });
    store.dispatch({ type: 'assignRecording', recordingId: 'r1', gain: 0.5 });

    const storage = fakeStorage();
    saveState(storage, store.getState());

    const raw = storage.getItem(KIT_KEY);
    expect(raw).not.toBeNull();
    expect(raw).not.toContain('pcm');
    expect(JSON.parse(raw ?? '{}')).toEqual({
      version: 1,
      data: {
        kit: {
          on: true,
          activeKitId: 'fm-acoustic',
          padIndex: 7,
          overrides: [
            {
              kitId: 'fm-acoustic',
              padIndex: 7,
              recordingId: 'r1',
              gain: 0.5,
            },
          ],
        },
        recordings: [REC],
      },
    });

    const loaded = loadState(storage);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.kit).toEqual(store.getState().kit);
    expect(loaded.state.recordings).toEqual(store.getState().recordings);
  });

  it('validates every DRUM_KITS id and falls back on an unknown one with a warning', () => {
    for (const kit of DRUM_KITS) {
      const storage = fakeStorage();
      storage.setItem(
        KIT_KEY,
        JSON.stringify({
          version: 1,
          data: { kit: { on: true, activeKitId: kit.id }, recordings: [] },
        }),
      );
      const loaded = loadState(storage);
      expect(loaded.warnings).toEqual([]);
      expect(loaded.state.kit?.activeKitId).toBe(kit.id);
      expect(loaded.state.kit?.on).toBe(true);
    }

    const storage = fakeStorage();
    storage.setItem(
      KIT_KEY,
      JSON.stringify({
        version: 1,
        data: {
          kit: { on: true, activeKitId: 'no-such-kit', padIndex: 4 },
          recordings: [],
        },
      }),
    );
    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(1);
    expect(loaded.warnings[0]).toContain(KIT_KEY);
    expect(loaded.state.kit?.activeKitId).toBe(DRUM_KITS[0].id);
    expect(loaded.state.kit?.padIndex).toBe(4);
  });

  it('clamps pad index and drops invalid overrides and recordings with warnings', () => {
    const storage = fakeStorage();
    storage.setItem(
      KIT_KEY,
      JSON.stringify({
        version: 1,
        data: {
          kit: {
            on: true,
            activeKitId: 'beat',
            padIndex: 99,
            overrides: [
              { kitId: 'beat', padIndex: 16, recordingId: 'r1', gain: 1 },
              { kitId: 'ghost', padIndex: 2, recordingId: 'r1', gain: 1 },
              { kitId: 'beat', padIndex: 3, recordingId: 'missing', gain: 1 },
              { kitId: 'beat', padIndex: 4, recordingId: 'r1', gain: 9 },
            ],
          },
          recordings: [
            { ...REC, pcm: [0.1, 0.2] },
            { id: '', name: 'BAD', sampleRate: 44100, frames: 10 },
            'garbage',
          ],
        },
      }),
    );

    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(5);
    expect(loaded.warnings.every((warning) => warning.includes(KIT_KEY))).toBe(
      true,
    );
    expect(loaded.state.kit?.padIndex).toBe(15);
    expect(loaded.state.kit?.overrides).toEqual([
      { kitId: 'beat', padIndex: 4, recordingId: 'r1', gain: 1 },
    ]);
    expect(loaded.state.recordings).toEqual([REC]);
    expect(
      Object.prototype.hasOwnProperty.call(loaded.state.recordings?.[0], 'pcm'),
    ).toBe(false);
  });

  it('an unknown version of the kit key falls back to defaults with a warning', () => {
    const storage = fakeStorage();
    storage.setItem(
      KIT_KEY,
      JSON.stringify({
        version: 2,
        data: { kit: { on: true, activeKitId: 'beat' }, recordings: [] },
      }),
    );
    const loaded = loadState(storage);
    expect(loaded.warnings).toHaveLength(1);
    expect(loaded.warnings[0]).toContain(KIT_KEY);
    expect(loaded.state.kit).toEqual(EXPECTED_KIT_DEFAULT);
    expect(loaded.state.recordings).toEqual([]);
  });

  it('missing kit key loads defaults alongside existing v1 keys', () => {
    const storage = fakeStorage();
    storage.setItem(
      EDIT_KEY,
      JSON.stringify({ version: 1, data: EXPECTED_EDIT_DEFAULT }),
    );
    const loaded = loadState(storage);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.state.edit).toEqual(EXPECTED_EDIT_DEFAULT);
    expect(loaded.state.kit).toEqual(EXPECTED_KIT_DEFAULT);
    expect(loaded.state.recordings).toEqual([]);
  });
});
