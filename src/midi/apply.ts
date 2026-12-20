// Pure mapping from parsed MIDI actions to store dispatches and engine
// forwards. No DOM, no timers: callers pass a dispatch function and forward
// the returned note/pitch/sustain/cc values to the engine.

import type { FilterType, ReverbType } from '../engine/types.ts';
import type { SetEffectAction, StoreAction } from '../state/store.ts';
import { clampPresetSlot } from '../state/store.ts';
import { effectCcTarget } from './midi.ts';
import type { MidiAction } from './midi.ts';

export type MidiDispatch = (action: StoreAction) => void;

/** Values that belong to the engine rather than the store. */
export type MidiForward =
  | { type: 'noteOn'; note: number; velocity: number }
  | { type: 'noteOff'; note: number }
  | { type: 'pitchBend'; semitones: number }
  | { type: 'sustain'; value: number }
  | { type: 'cc'; controller: number; value: number; channel: number };

const FILTER_TYPES: readonly FilterType[] = ['lp', 'bp', 'hp'];
const REVERB_TYPES: readonly ReverbType[] = ['room', 'hall', 'plate'];

function clampParam(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, Math.round(value)));
}

/** MIDI switch convention: CC 64 and above is on. */
function onOff(value: number): boolean {
  return value >= 64;
}

/** Split 0-127 into equal thirds: 0 LP/Room, 1 BP/Hall, 2 HP/Plate. */
function pickType<T>(types: readonly T[], value: number): T {
  const safe = Number.isFinite(value) ? value : 0;
  const clamped = Math.min(127, Math.max(0, safe));
  const index = Math.floor((clamped * types.length) / 128);
  return types[Math.min(types.length - 1, index)];
}

/** Map one Effect Chn CC (0-23) to a typed setEffect action. */
function effectAction(controller: number, value: number): SetEffectAction | null {
  if (!Number.isInteger(controller)) return null;
  const target = effectCcTarget(controller);
  if (target === null) return null;
  switch (target.effect) {
    case 'filter':
      if (target.field === 'on') {
        return { type: 'setEffect', name: 'filter', value: { on: onOff(value) } };
      }
      if (target.field === 'type') {
        return {
          type: 'setEffect',
          name: 'filter',
          value: { type: pickType(FILTER_TYPES, value) },
        };
      }
      if (target.field === 'cutoff') {
        return {
          type: 'setEffect',
          name: 'filter',
          value: { cutoff: clampParam(value, target.max) },
        };
      }
      return {
        type: 'setEffect',
        name: 'filter',
        value: { q: clampParam(value, target.max) },
      };
    case 'reverb':
      if (target.field === 'on') {
        return { type: 'setEffect', name: 'reverb', value: { on: onOff(value) } };
      }
      if (target.field === 'type') {
        return {
          type: 'setEffect',
          name: 'reverb',
          value: { type: pickType(REVERB_TYPES, value) },
        };
      }
      if (target.field === 'decay') {
        return {
          type: 'setEffect',
          name: 'reverb',
          value: { decay: clampParam(value, target.max) },
        };
      }
      return {
        type: 'setEffect',
        name: 'reverb',
        value: { mix: clampParam(value, target.max) },
      };
    case 'delay':
      if (target.field === 'on') {
        return { type: 'setEffect', name: 'delay', value: { on: onOff(value) } };
      }
      if (target.field === 'decay') {
        return {
          type: 'setEffect',
          name: 'delay',
          value: { decay: clampParam(value, target.max) },
        };
      }
      if (target.field === 'rate') {
        return {
          type: 'setEffect',
          name: 'delay',
          value: { rate: clampParam(value, target.max) },
        };
      }
      return {
        type: 'setEffect',
        name: 'delay',
        value: { mix: clampParam(value, target.max) },
      };
    case 'distortion':
      if (target.field === 'on') {
        return {
          type: 'setEffect',
          name: 'distortion',
          value: { on: onOff(value) },
        };
      }
      if (target.field === 'gain') {
        return {
          type: 'setEffect',
          name: 'distortion',
          value: { gain: clampParam(value, target.max) },
        };
      }
      if (target.field === 'tone') {
        return {
          type: 'setEffect',
          name: 'distortion',
          value: { tone: clampParam(value, target.max) },
        };
      }
      return {
        type: 'setEffect',
        name: 'distortion',
        value: { level: clampParam(value, target.max) },
      };
    case 'chorus':
      if (target.field === 'on') {
        return { type: 'setEffect', name: 'chorus', value: { on: onOff(value) } };
      }
      if (target.field === 'freq') {
        return {
          type: 'setEffect',
          name: 'chorus',
          value: { freq: clampParam(value, target.max) },
        };
      }
      if (target.field === 'depth') {
        return {
          type: 'setEffect',
          name: 'chorus',
          value: { depth: clampParam(value, target.max) },
        };
      }
      return {
        type: 'setEffect',
        name: 'chorus',
        value: { mix: clampParam(value, target.max) },
      };
    case 'phaser':
      if (target.field === 'on') {
        return { type: 'setEffect', name: 'phaser', value: { on: onOff(value) } };
      }
      if (target.field === 'freq') {
        return {
          type: 'setEffect',
          name: 'phaser',
          value: { freq: clampParam(value, target.max) },
        };
      }
      if (target.field === 'depth') {
        return {
          type: 'setEffect',
          name: 'phaser',
          value: { depth: clampParam(value, target.max) },
        };
      }
      return {
        type: 'setEffect',
        name: 'phaser',
        value: { mix: clampParam(value, target.max) },
      };
  }
}

/**
 * Dispatch store actions for one parsed MIDI action and return the value the
 * engine should receive (notes, pitch bend, sustain, mod/breath/foot CC).
 * `programChange` dispatches `selectPreset`; `effectCc` dispatches `setEffect`
 * with the parameter clamped to its range. Returns null when nothing is
 * forwarded (store-only or ignored actions).
 */
export function applyMidiAction(
  action: MidiAction,
  dispatch: MidiDispatch,
): MidiForward | null {
  switch (action.type) {
    case 'noteOn':
      return {
        type: 'noteOn',
        note: action.note,
        velocity: action.velocity,
      };
    case 'noteOff':
      return { type: 'noteOff', note: action.note };
    case 'pitchBend':
      return { type: 'pitchBend', semitones: action.semitones };
    case 'sustain':
      return { type: 'sustain', value: action.value };
    case 'cc':
      return {
        type: 'cc',
        controller: action.controller,
        value: action.value,
        channel: action.channel,
      };
    case 'programChange': {
      dispatch({ type: 'selectPreset', slot: clampPresetSlot(action.slot) });
      return null;
    }
    case 'effectCc': {
      const storeAction = effectAction(action.controller, action.value);
      if (storeAction !== null) dispatch(storeAction);
      return null;
    }
    case 'ignore':
      return null;
  }
}
