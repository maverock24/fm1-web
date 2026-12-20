import { describe, expect, it, vi } from 'vitest';
import type { StoreAction } from '../state/store.ts';
import { applyMidiAction } from './apply.ts';
import {
  EFFECT_CC_TARGETS,
  enableMidi,
  midiSupport,
  parseMidi,
} from './midi.ts';
import type { MidiSettings, MidiStatus } from './midi.ts';

const settings: MidiSettings = {
  midiChannel: 'all',
  effectChannel: 2,
  pitchBendRange: 12,
};

function fakeInput(id: string, name: string) {
  const listeners: Array<(event: unknown) => void> = [];
  return {
    id,
    name,
    listeners,
    addEventListener(type: string, listener: (event: unknown) => void) {
      if (type === 'midimessage') listeners.push(listener);
    },
  };
}

function fakeAccess(inputs: Map<string, ReturnType<typeof fakeInput>>) {
  const stateListeners: Array<(event: unknown) => void> = [];
  return {
    inputs,
    stateListeners,
    addEventListener(type: string, listener: (event: unknown) => void) {
      if (type === 'statechange') stateListeners.push(listener);
    },
  };
}

describe('parseMidi: notes', () => {
  it('parses note on and note off bytes', () => {
    expect(parseMidi([0x90, 60, 100], settings)).toEqual({
      type: 'noteOn',
      note: 60,
      velocity: 100,
    });
    expect(parseMidi(new Uint8Array([0x80, 60, 64]), settings)).toEqual({
      type: 'noteOff',
      note: 60,
    });
  });

  it('treats note on with velocity 0 as note off', () => {
    expect(parseMidi([0x90, 60, 0], settings)).toEqual({
      type: 'noteOff',
      note: 60,
    });
    expect(parseMidi([0x93, 72, 0], settings)).toEqual({
      type: 'noteOff',
      note: 72,
    });
  });

  it('filters notes by the MIDI channel', () => {
    const ch5: MidiSettings = { ...settings, midiChannel: 5 };
    expect(parseMidi([0x92, 60, 100], ch5)).toEqual({ type: 'ignore' });
    expect(parseMidi([0x80, 60, 0], ch5)).toEqual({ type: 'ignore' });
    expect(parseMidi([0x94, 60, 100], ch5)).toEqual({
      type: 'noteOn',
      note: 60,
      velocity: 100,
    });
    expect(parseMidi([0x94, 60, 0], ch5)).toEqual({ type: 'noteOff', note: 60 });
    expect(parseMidi([0x92, 60, 100], settings)).toEqual({
      type: 'noteOn',
      note: 60,
      velocity: 100,
    });
  });
});

describe('parseMidi: pitch bend', () => {
  it('converts centre and extremes with a 12 semitone range', () => {
    // 8192 = centre; LSB = data1, MSB = data2 (64 << 7 = 8192).
    expect(parseMidi([0xe0, 0, 64], settings)).toEqual({
      type: 'pitchBend',
      semitones: 0,
    });
    expect(parseMidi([0xe0, 0, 0], settings)).toEqual({
      type: 'pitchBend',
      semitones: -12,
    });
    // 16383 = 127 | (127 << 7): (8191 / 8192) * 12 = 11.99853515625.
    expect(parseMidi([0xe0, 127, 127], settings)).toEqual({
      type: 'pitchBend',
      semitones: 11.99853515625,
    });
    // 12288 = half up: (4096 / 8192) * 12 = 6.
    expect(parseMidi([0xe0, 0, 96], settings)).toEqual({
      type: 'pitchBend',
      semitones: 6,
    });
  });

  it('scales by pitchBendRange and filters by MIDI channel', () => {
    const ch2: MidiSettings = { ...settings, midiChannel: 2 };
    expect(parseMidi([0xe1, 0, 0], ch2)).toEqual({
      type: 'pitchBend',
      semitones: -12,
    });
    expect(parseMidi([0xe0, 0, 0], ch2)).toEqual({ type: 'ignore' });
    expect(
      parseMidi([0xe0, 0, 0], { ...settings, pitchBendRange: 2 }),
    ).toEqual({ type: 'pitchBend', semitones: -2 });
  });
});

describe('parseMidi: program change', () => {
  it('selects slot = value with PC 0 = slot 0', () => {
    expect(parseMidi([0xc0, 0], settings)).toEqual({
      type: 'programChange',
      slot: 0,
    });
    expect(parseMidi([0xc0, 127], settings)).toEqual({
      type: 'programChange',
      slot: 127,
    });
    expect(parseMidi([0xc1, 42], settings)).toEqual({
      type: 'programChange',
      slot: 42,
    });
  });

  it('filters program change by the MIDI channel', () => {
    const ch2: MidiSettings = { ...settings, midiChannel: 2 };
    expect(parseMidi([0xc1, 5], ch2)).toEqual({
      type: 'programChange',
      slot: 5,
    });
    expect(parseMidi([0xc0, 5], ch2)).toEqual({ type: 'ignore' });
  });
});

describe('parseMidi: control change', () => {
  it('maps sustain CC64 on the MIDI channel', () => {
    expect(parseMidi([0xb0, 64, 127], settings)).toEqual({
      type: 'sustain',
      value: 127,
    });
    expect(parseMidi([0xb0, 64, 0], settings)).toEqual({
      type: 'sustain',
      value: 0,
    });
    const ch5: MidiSettings = { ...settings, midiChannel: 5 };
    expect(parseMidi([0xb1, 64, 127], ch5)).toEqual({ type: 'ignore' });
    expect(parseMidi([0xb4, 64, 127], ch5)).toEqual({
      type: 'sustain',
      value: 127,
    });
  });

  it('passes CC1 mod, CC2 breath and CC4 foot on the MIDI channel', () => {
    for (const controller of [1, 2, 4]) {
      expect(parseMidi([0xb0, controller, 80], settings)).toEqual({
        type: 'cc',
        controller,
        value: 80,
        channel: 1,
      });
    }
    const ch5: MidiSettings = { ...settings, midiChannel: 5 };
    expect(parseMidi([0xb0, 1, 80], ch5)).toEqual({ type: 'ignore' });
    expect(parseMidi([0xb4, 2, 80], ch5)).toEqual({
      type: 'cc',
      controller: 2,
      value: 80,
      channel: 5,
    });
  });

  it('drops CC120 and CC123 on every channel', () => {
    for (const controller of [120, 123]) {
      expect(parseMidi([0xb0, controller, 0], settings)).toEqual({
        type: 'ignore',
      });
      expect(parseMidi([0xb2, controller, 0], settings)).toEqual({
        type: 'ignore',
      });
      expect(
        parseMidi([0xb1, controller, 0], { ...settings, effectChannel: 2 }),
      ).toEqual({ type: 'ignore' });
    }
  });

  it('never maps CC7 on the MIDI channel to volume', () => {
    // CC7 must only act as reverb mix on the Effect Chn (channel 2 here).
    expect(parseMidi([0xb0, 7, 100], settings)).toEqual({ type: 'ignore' });
    expect(parseMidi([0xb1, 7, 100], settings)).toEqual({
      type: 'effectCc',
      controller: 7,
      value: 100,
    });
    expect(parseMidi([0xb2, 7, 100], settings)).toEqual({ type: 'ignore' });
  });
});

describe('parseMidi: Effect Chn CC 0-23', () => {
  const expected: Array<[number, string, string]> = [
    [0, 'filter', 'on'],
    [1, 'filter', 'type'],
    [2, 'filter', 'cutoff'],
    [3, 'filter', 'q'],
    [4, 'reverb', 'on'],
    [5, 'reverb', 'type'],
    [6, 'reverb', 'decay'],
    [7, 'reverb', 'mix'],
    [8, 'delay', 'on'],
    [9, 'delay', 'decay'],
    [10, 'delay', 'rate'],
    [11, 'delay', 'mix'],
    [12, 'distortion', 'on'],
    [13, 'distortion', 'gain'],
    [14, 'distortion', 'tone'],
    [15, 'distortion', 'level'],
    [16, 'chorus', 'on'],
    [17, 'chorus', 'freq'],
    [18, 'chorus', 'depth'],
    [19, 'chorus', 'mix'],
    [20, 'phaser', 'on'],
    [21, 'phaser', 'freq'],
    [22, 'phaser', 'depth'],
    [23, 'phaser', 'mix'],
  ];

  it('maps every CC 0-23 to the expected effect field and clamps to max', () => {
    expect(EFFECT_CC_TARGETS).toHaveLength(24);
    expect(expected).toHaveLength(24);
    for (const [cc, effect, field] of expected) {
      const target = EFFECT_CC_TARGETS[cc];
      expect(target.controller).toBe(cc);
      expect(target.effect).toBe(effect);
      expect(target.field).toBe(field);

      // Effect Chn 2 carries CC 0-23; byte 0xB1 is channel 2.
      const parsed = parseMidi([0xb1, cc, 127], settings);
      expect(parsed).toEqual({ type: 'effectCc', controller: cc, value: 127 });
      if (parsed === null || parsed.type !== 'effectCc') {
        throw new Error(`CC ${cc} did not parse to effectCc`);
      }

      const dispatched: StoreAction[] = [];
      expect(applyMidiAction(parsed, (a) => dispatched.push(a))).toBeNull();
      expect(dispatched).toHaveLength(1);
      const action = dispatched[0];
      if (action === undefined || action.type !== 'setEffect') {
        throw new Error(`CC ${cc} did not dispatch setEffect`);
      }
      expect(action.name).toBe(effect);
      expect(Object.keys(action.value)).toEqual([field]);
      const expectedValue =
        field === 'on'
          ? true
          : field === 'type'
            ? effect === 'filter'
              ? 'hp'
              : 'plate'
            : target.max;
      expect(Object.values(action.value)[0]).toBe(expectedValue);
    }
  });

  it('leaves effect CCs on other channels alone', () => {
    // Effect Chn 2 = status 0xB1; channel 3 (0xB2) and channel 1 (0xB0) miss.
    expect(parseMidi([0xb2, 7, 100], settings)).toEqual({ type: 'ignore' });
    expect(parseMidi([0xb0, 7, 100], settings)).toEqual({ type: 'ignore' });
  });
});

describe('parseMidi: dropped and malformed input', () => {
  it('drops SysEx and other system messages', () => {
    expect(parseMidi([0xf0, 0x43, 0x00, 0x01, 0xf7], settings)).toEqual({
      type: 'ignore',
    });
    expect(parseMidi([0xf7], settings)).toEqual({ type: 'ignore' });
    expect(parseMidi([0xf1, 0x00], settings)).toEqual({ type: 'ignore' });
    expect(parseMidi([0xf8], settings)).toEqual({ type: 'ignore' });
    expect(parseMidi([0xfe], settings)).toEqual({ type: 'ignore' });
  });

  it('drops unknown statuses and short messages', () => {
    // Data byte where a status byte belongs, and known statuses with no action.
    expect(parseMidi([], settings)).toBeNull();
    expect(parseMidi([0x40, 0x00], settings)).toBeNull();
    expect(parseMidi([0x90, 60], settings)).toBeNull();
    expect(parseMidi([0xc0], settings)).toBeNull();
    expect(parseMidi([0xa0, 60, 100], settings)).toEqual({ type: 'ignore' });
    expect(parseMidi([0xd0, 100], settings)).toEqual({ type: 'ignore' });
  });
});

describe('midiSupport and enableMidi', () => {
  it('midiSupport is false when requestMIDIAccess is missing', () => {
    expect(midiSupport(null)).toBe(false);
    expect(midiSupport(undefined)).toBe(false);
    expect(midiSupport({})).toBe(false);
    expect(midiSupport({ requestMIDIAccess: 'yes' })).toBe(false);
    expect(midiSupport({ requestMIDIAccess: () => undefined })).toBe(true);
  });

  it('enableMidi calls requestMIDIAccess with zero arguments and lists inputs', async () => {
    const input = fakeInput('in-1', 'Fake Keys');
    const access = fakeAccess(new Map([[input.id, input]]));
    const query = vi.fn(async () => ({ state: 'prompt' }));
    const request = vi.fn(async () => access);
    const nav = { permissions: { query }, requestMIDIAccess: request };
    const messages: Array<Uint8Array | number[]> = [];
    const states: MidiStatus[] = [];

    const status = await enableMidi(
      nav,
      (data) => messages.push(data),
      (s) => states.push(s),
    );

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith();
    expect(request.mock.calls[0]).toHaveLength(0);
    expect(request.mock.calls[0]).toEqual([]);
    expect(JSON.stringify(request.mock.calls)).not.toContain('sysex');
    expect(query).toHaveBeenCalledWith({ name: 'midi' });
    expect(status.supported).toBe(true);
    expect(status.state).toBe('enabled');
    expect(status.permission).toBe('prompt');
    expect(status.inputs).toEqual(['Fake Keys']);
    expect(states).toHaveLength(1);
    expect(states[0]?.inputs).toEqual(['Fake Keys']);
    expect(input.listeners).toHaveLength(1);

    // Delivered messages reach onMessage.
    for (const listener of input.listeners) {
      listener({ data: new Uint8Array([0x90, 60, 100]) });
    }
    expect(messages).toHaveLength(1);
    const first = messages[0];
    if (first === undefined) throw new Error('no message delivered');
    expect(parseMidi(first, settings)).toEqual({
      type: 'noteOn',
      note: 60,
      velocity: 100,
    });

    // A statechange reports new inputs and subscribes them.
    const added = fakeInput('in-2', 'Second Keys');
    access.inputs.set(added.id, added);
    for (const listener of access.stateListeners) listener({});
    expect(states.at(-1)?.inputs).toEqual(['Fake Keys', 'Second Keys']);
    expect(added.listeners).toHaveLength(1);
  });

  it('enableMidi works without a permissions API', async () => {
    const input = fakeInput('in-1', 'Plain Input');
    const access = fakeAccess(new Map([[input.id, input]]));
    const request = vi.fn(async () => access);
    const status = await enableMidi({ requestMIDIAccess: request }, () => {});
    expect(request).toHaveBeenCalledWith();
    expect(status.state).toBe('enabled');
    expect(status.inputs).toEqual(['Plain Input']);
    expect(status.permission).toBeUndefined();
  });

  it('enableMidi reports denied when requestMIDIAccess rejects', async () => {
    const err = new Error('permission blocked');
    err.name = 'NotAllowedError';
    const request = vi.fn(async () => {
      throw err;
    });
    const query = vi.fn(async () => ({ state: 'denied' }));
    const status = await enableMidi(
      { permissions: { query }, requestMIDIAccess: request },
      () => {},
    );
    expect(status.supported).toBe(true);
    expect(status.state).toBe('denied');
    expect(status.permission).toBe('denied');
    expect(status.error).toBe('permission blocked');
    expect(status.inputs).toEqual([]);
  });

  it('enableMidi reports error for other rejections', async () => {
    const request = vi.fn(async () => {
      throw new Error('boom');
    });
    const status = await enableMidi(
      { requestMIDIAccess: request },
      () => {},
    );
    expect(status.state).toBe('error');
    expect(status.error).toBe('boom');
  });

  it('enableMidi returns unsupported when requestMIDIAccess is absent', async () => {
    const query = vi.fn(async () => ({ state: 'prompt' }));
    const status = await enableMidi({ permissions: { query } }, () => {});
    expect(status.supported).toBe(false);
    expect(status.state).toBe('unsupported');
    expect(status.inputs).toEqual([]);
    expect(midiSupport({})).toBe(false);
  });
});
