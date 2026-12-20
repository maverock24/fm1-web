// Web MIDI input for fm1-web: availability probe, permission + access flow and
// a pure byte-level parser. No sysex is ever requested and no MIDI output is
// opened. Structural navigator shapes keep this module runnable under Node.

/** Settings slice the parser needs; matches Settings in state/store.ts. */
export interface MidiSettings {
  midiChannel: 'all' | number;
  effectChannel: number;
  pitchBendRange: number;
}

/** Parsed MIDI result kinds. `ignore` means a well-formed message that maps
 *  to no action (dropped). `null` from parseMidi means malformed input. */
export type MidiAction =
  | { type: 'noteOn'; note: number; velocity: number }
  | { type: 'noteOff'; note: number }
  | { type: 'pitchBend'; semitones: number }
  | { type: 'programChange'; slot: number }
  | { type: 'sustain'; value: number }
  | { type: 'cc'; controller: number; value: number; channel: number }
  | { type: 'effectCc'; controller: number; value: number }
  | { type: 'ignore' };

/**
 * Effect Chn CC 0-23 targets, in table order: filter, reverb, delay,
 * distortion, chorus, phaser. `max` is the parameter maximum: `on` is 0|1,
 * `type` is the highest type index (2), numbers use their patch range.
 */
export type EffectCcTarget =
  | { controller: 0; effect: 'filter'; field: 'on'; max: 1 }
  | { controller: 1; effect: 'filter'; field: 'type'; max: 2 }
  | { controller: 2; effect: 'filter'; field: 'cutoff'; max: 107 }
  | { controller: 3; effect: 'filter'; field: 'q'; max: 10 }
  | { controller: 4; effect: 'reverb'; field: 'on'; max: 1 }
  | { controller: 5; effect: 'reverb'; field: 'type'; max: 2 }
  | { controller: 6; effect: 'reverb'; field: 'decay'; max: 100 }
  | { controller: 7; effect: 'reverb'; field: 'mix'; max: 100 }
  | { controller: 8; effect: 'delay'; field: 'on'; max: 1 }
  | { controller: 9; effect: 'delay'; field: 'decay'; max: 100 }
  | { controller: 10; effect: 'delay'; field: 'rate'; max: 100 }
  | { controller: 11; effect: 'delay'; field: 'mix'; max: 100 }
  | { controller: 12; effect: 'distortion'; field: 'on'; max: 1 }
  | { controller: 13; effect: 'distortion'; field: 'gain'; max: 100 }
  | { controller: 14; effect: 'distortion'; field: 'tone'; max: 100 }
  | { controller: 15; effect: 'distortion'; field: 'level'; max: 100 }
  | { controller: 16; effect: 'chorus'; field: 'on'; max: 1 }
  | { controller: 17; effect: 'chorus'; field: 'freq'; max: 100 }
  | { controller: 18; effect: 'chorus'; field: 'depth'; max: 100 }
  | { controller: 19; effect: 'chorus'; field: 'mix'; max: 100 }
  | { controller: 20; effect: 'phaser'; field: 'on'; max: 1 }
  | { controller: 21; effect: 'phaser'; field: 'freq'; max: 100 }
  | { controller: 22; effect: 'phaser'; field: 'depth'; max: 100 }
  | { controller: 23; effect: 'phaser'; field: 'mix'; max: 100 };

/** Index is the CC number (0-23) on the Effect Chn. */
export const EFFECT_CC_TARGETS: readonly EffectCcTarget[] = [
  { controller: 0, effect: 'filter', field: 'on', max: 1 },
  { controller: 1, effect: 'filter', field: 'type', max: 2 },
  { controller: 2, effect: 'filter', field: 'cutoff', max: 107 },
  { controller: 3, effect: 'filter', field: 'q', max: 10 },
  { controller: 4, effect: 'reverb', field: 'on', max: 1 },
  { controller: 5, effect: 'reverb', field: 'type', max: 2 },
  { controller: 6, effect: 'reverb', field: 'decay', max: 100 },
  { controller: 7, effect: 'reverb', field: 'mix', max: 100 },
  { controller: 8, effect: 'delay', field: 'on', max: 1 },
  { controller: 9, effect: 'delay', field: 'decay', max: 100 },
  { controller: 10, effect: 'delay', field: 'rate', max: 100 },
  { controller: 11, effect: 'delay', field: 'mix', max: 100 },
  { controller: 12, effect: 'distortion', field: 'on', max: 1 },
  { controller: 13, effect: 'distortion', field: 'gain', max: 100 },
  { controller: 14, effect: 'distortion', field: 'tone', max: 100 },
  { controller: 15, effect: 'distortion', field: 'level', max: 100 },
  { controller: 16, effect: 'chorus', field: 'on', max: 1 },
  { controller: 17, effect: 'chorus', field: 'freq', max: 100 },
  { controller: 18, effect: 'chorus', field: 'depth', max: 100 },
  { controller: 19, effect: 'chorus', field: 'mix', max: 100 },
  { controller: 20, effect: 'phaser', field: 'on', max: 1 },
  { controller: 21, effect: 'phaser', field: 'freq', max: 100 },
  { controller: 22, effect: 'phaser', field: 'depth', max: 100 },
  { controller: 23, effect: 'phaser', field: 'mix', max: 100 },
];

/** Effect Chn CC 0-23; every other CC falls through to the MIDI Chn rules. */
export function effectCcTarget(controller: number): EffectCcTarget | null {
  if (
    !Number.isInteger(controller) ||
    controller < 0 ||
    controller >= EFFECT_CC_TARGETS.length
  ) {
    return null;
  }
  return EFFECT_CC_TARGETS[controller] ?? null;
}

/**
 * Parse one MIDI message. Channel numbers are 1..16 (status low nibble + 1).
 * Returns `null` for malformed input, `{ type: 'ignore' }` for well-formed
 * messages that produce no action (system/SysEx, wrong channel, CC120/123,
 * aftertouch, unused CCs).
 */
export function parseMidi(
  data: Uint8Array | number[],
  settings: MidiSettings,
): MidiAction | null {
  if (data.length === 0) return null;
  const status = data[0] & 0xff;
  if (status < 0x80) return null;
  // SysEx (0xF0), system common and realtime messages are always dropped.
  if (status >= 0xf0) return { type: 'ignore' };

  const kind = status & 0xf0;
  const channel = (status & 0x0f) + 1;
  const midiMatch =
    settings.midiChannel === 'all' || settings.midiChannel === channel;
  const effectMatch = settings.effectChannel === channel;
  const d1 = (data[1] ?? 0) & 0x7f;
  const d2 = (data[2] ?? 0) & 0x7f;

  switch (kind) {
    case 0x80: {
      if (data.length < 3) return null;
      if (!midiMatch) return { type: 'ignore' };
      return { type: 'noteOff', note: d1 };
    }
    case 0x90: {
      if (data.length < 3) return null;
      if (!midiMatch) return { type: 'ignore' };
      // Velocity 0 note-on is a note-off.
      if (d2 === 0) return { type: 'noteOff', note: d1 };
      return { type: 'noteOn', note: d1, velocity: d2 };
    }
    case 0xb0: {
      if (data.length < 3) return null;
      // All Notes Off / All Sound Off are ignored.
      if (d1 === 120 || d1 === 123) return { type: 'ignore' };
      // Effect Chn carries CC 0-23; CC7 is reverb mix, never volume.
      if (effectMatch && d1 <= 23) {
        return { type: 'effectCc', controller: d1, value: d2 };
      }
      if (d1 === 64) {
        if (!midiMatch) return { type: 'ignore' };
        return { type: 'sustain', value: d2 };
      }
      // Mod wheel (1), breath (2), foot (4) on the MIDI Chn.
      if (d1 === 1 || d1 === 2 || d1 === 4) {
        if (!midiMatch) return { type: 'ignore' };
        return { type: 'cc', controller: d1, value: d2, channel };
      }
      return { type: 'ignore' };
    }
    case 0xc0: {
      if (data.length < 2) return null;
      if (!midiMatch) return { type: 'ignore' };
      // PC 0 selects preset 1, i.e. slot 0.
      return { type: 'programChange', slot: d1 };
    }
    case 0xe0: {
      if (data.length < 3) return null;
      if (!midiMatch) return { type: 'ignore' };
      const raw = d1 | (d2 << 7);
      const semitones = ((raw - 8192) / 8192) * settings.pitchBendRange;
      return { type: 'pitchBend', semitones };
    }
    default:
      // Polyphonic (0xA0) and channel (0xD0) aftertouch carry no action.
      return { type: 'ignore' };
  }
}

/** Structural navigator shapes so tests can pass plain fakes in Node. */
export interface MidiMessageEventLike {
  data?: Uint8Array | number[];
}

export type MidiMessageHandler = (data: Uint8Array | number[]) => void;

export interface MidiInputLike {
  id?: string;
  name?: string | null;
  addEventListener?: (type: string, listener: (event: unknown) => void) => void;
  onmidimessage?: ((event: MidiMessageEventLike) => void) | null;
}

export interface MidiInputMapLike {
  values?: () => Iterable<MidiInputLike>;
  forEach?: (callback: (input: MidiInputLike) => void) => void;
}

export interface MidiAccessLike {
  inputs: MidiInputMapLike;
  addEventListener?: (type: string, listener: (event: unknown) => void) => void;
  onstatechange?: ((event: unknown) => void) | null;
}

export interface MidiPermissionsLike {
  query(descriptor: { name: string }): Promise<{ state: string }>;
}

export interface MidiNavigatorLike {
  requestMIDIAccess?: () => Promise<MidiAccessLike>;
  permissions?: MidiPermissionsLike;
}

export type MidiStatusState = 'enabled' | 'denied' | 'unsupported' | 'error';

export interface MidiStatus {
  supported: boolean;
  state: MidiStatusState;
  /** Names of the connected inputs. */
  inputs: string[];
  /** Result of navigator.permissions.query({ name: 'midi' }), when queried. */
  permission?: string;
  /** Failure message when state is 'denied' or 'error'. */
  error?: string;
}

export type MidiStatusHandler = (status: MidiStatus) => void;

/** True only when navigator.requestMIDIAccess is a function. */
export function midiSupport(nav: unknown): boolean {
  if (typeof nav !== 'object' || nav === null) return false;
  const candidate = nav as Partial<MidiNavigatorLike>;
  return typeof candidate.requestMIDIAccess === 'function';
}

function inputName(input: MidiInputLike): string {
  if (typeof input.name === 'string' && input.name.length > 0) {
    return input.name;
  }
  if (typeof input.id === 'string' && input.id.length > 0) return input.id;
  return 'Unknown input';
}

function collectInputs(access: MidiAccessLike): MidiInputLike[] {
  const inputs = access.inputs;
  if (inputs === undefined || inputs === null) return [];
  if (typeof inputs.values === 'function') return [...inputs.values()];
  const collected: MidiInputLike[] = [];
  if (typeof inputs.forEach === 'function') {
    inputs.forEach((input) => collected.push(input));
  }
  return collected;
}

function readData(event: unknown): Uint8Array | number[] | null {
  if (event instanceof Uint8Array || Array.isArray(event)) return event;
  if (typeof event === 'object' && event !== null && 'data' in event) {
    const data = (event as MidiMessageEventLike).data;
    if (data instanceof Uint8Array || Array.isArray(data)) return data;
  }
  return null;
}

function listenInput(
  input: MidiInputLike,
  handler: (event: unknown) => void,
): void {
  if (typeof input.addEventListener === 'function') {
    input.addEventListener('midimessage', handler);
    return;
  }
  input.onmidimessage = handler;
}

function listenState(
  access: MidiAccessLike,
  handler: (event: unknown) => void,
): void {
  if (typeof access.addEventListener === 'function') {
    access.addEventListener('statechange', handler);
    return;
  }
  access.onstatechange = handler;
}

/**
 * Ask for MIDI access and subscribe every input. Always calls
 * navigator.requestMIDIAccess() with zero arguments (never sysex). Queries
 * navigator.permissions for 'midi' first when that API is present.
 */
export async function enableMidi(
  nav: unknown,
  onMessage: MidiMessageHandler,
  onStateChange: MidiStatusHandler = () => {},
): Promise<MidiStatus> {
  if (!midiSupport(nav)) {
    const unsupported: MidiStatus = {
      supported: false,
      state: 'unsupported',
      inputs: [],
    };
    onStateChange(unsupported);
    return unsupported;
  }
  const navigatorLike = nav as MidiNavigatorLike;
  const request = navigatorLike.requestMIDIAccess;
  if (typeof request !== 'function') {
    const unsupported: MidiStatus = {
      supported: false,
      state: 'unsupported',
      inputs: [],
    };
    onStateChange(unsupported);
    return unsupported;
  }

  let permission: string | undefined;
  const permissions = navigatorLike.permissions;
  if (
    typeof permissions === 'object' &&
    permissions !== null &&
    typeof permissions.query === 'function'
  ) {
    try {
      const result = await permissions.query({ name: 'midi' });
      if (typeof result?.state === 'string') permission = result.state;
    } catch {
      permission = undefined;
    }
  }

  let access: MidiAccessLike;
  try {
    access = await request.call(navigatorLike);
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const message = err instanceof Error ? err.message : String(err);
    const denied =
      permission === 'denied' ||
      name === 'NotAllowedError' ||
      name === 'SecurityError';
    const status: MidiStatus = {
      supported: true,
      state: denied ? 'denied' : 'error',
      inputs: [],
      permission,
      error: message,
    };
    onStateChange(status);
    return status;
  }

  const subscribed = new WeakSet<object>();
  const subscribeAll = (): string[] => {
    const current = collectInputs(access);
    for (const input of current) {
      if (typeof input !== 'object' || input === null) continue;
      if (subscribed.has(input)) continue;
      subscribed.add(input);
      listenInput(input, (event) => {
        const data = readData(event);
        if (data !== null) onMessage(data);
      });
    }
    return current.map(inputName);
  };

  const status: MidiStatus = {
    supported: true,
    state: 'enabled',
    inputs: subscribeAll(),
    permission,
  };
  listenState(access, () => {
    onStateChange({ ...status, inputs: subscribeAll() });
  });
  onStateChange(status);
  return status;
}
