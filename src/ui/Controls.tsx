// Front-panel buttons and encoders for the FM-1 device.
//
// 14 buttons (research Q4): OCT- OCT+ FX SEL ENV LFO EDIT GLO HOME SAVE ARP
// SEQ PLAY REC. 7 encoders: SELECT ALGORITHM KNOB1 KNOB2 KNOB3 KNOB4 PRESETS.
//
// Button behaviour:
//   HOME / ENV / LFO / GLO / FX / ARP / SEQ  jump to that LCD page
//   SEL                                      cycle the LCD page forward
//   EDIT                                     jump to the ENV page for the selected operator
//   SAVE                                     save the edit buffer as a user preset
//   OCT- / OCT+                              shift the laptop-keyboard base octave
//   PLAY / REC                               toggle transport / record state
// Encoder behaviour: pointer drag up/down (3 px per step for touch and pen,
// 6 px for mouse), mouse wheel or arrow keys step the value; a plain click
// (no drag) steps up by one. SELECT cycles the page,
// ALGORITHM steps the patch algorithm, PRESETS steps the selected preset slot.
//
// KNOB1..KNOB4 per-page mapping (up = increase, down = decrease):
//   HOME      KNOB1 master level (step 0.05)   KNOB2 feedback 0..7
//             KNOB3 transpose -24..24          KNOB4 selected operator 0..5 (wraps)
//   ALGORITHM KNOB1 algorithm 0..31 (wraps)    KNOB2 feedback 0..7
//             KNOB3 selected operator 0..5     KNOB4 selected operator output 0..99
//   ENV       selected operator: KNOB1 R1, KNOB2 L1, KNOB3 R4, KNOB4 L4 (0..99)
//   LFO       KNOB1 speed, KNOB2 delay, KNOB3 PMD, KNOB4 AMD (0..99)
//   FX        KNOB1 filter cutoff 0..107, KNOB2 reverb mix 0..100,
//             KNOB3 delay mix 0..100, KNOB4 distortion gain 0..100
//   GLO       KNOB1 master level, KNOB2 transpose -24..24,
//             KNOB3 effect channel 1..16, KNOB4 pitch bend range 1..24
//   ARP       KNOB1 mode (cycles ARP_MODES), KNOB2 octave 1..4,
//             KNOB3 gate 0..100, KNOB4 tempo 20..600 (step 5)
//   KIT       KNOB1 kit (cycles DRUM_KITS, wraps), KNOB2 kit on/off
//             (toggles on any step), KNOB3 pad 0..15 (wraps),
//             KNOB4 no-op (pad source, reserved)
//   SEQ       KNOB1 bank 0..1, KNOB2 cursor step 0..15 (wraps),
//             KNOB3 cursor note (rest at -1, then 0..127),
//             KNOB4 cursor velocity 1..127
//   PRESETS   KNOB1 bank 0..7 (wraps, keeps the slot in the bank),
//             KNOB2 slot in bank 0..31 (wraps, keeps the bank),
//             KNOB3 feedback, KNOB4 transpose

import { useEffect, useRef } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { ARP_MODES } from '../engine/arp.ts';
import { DRUM_KITS } from '../engine/drums.ts';
import { BANKS, SLOTS_PER_BANK } from '../engine/presets/index.ts';
import { SEQ_STEPS } from '../engine/seq.ts';
import type { OperatorPatch, Patch } from '../engine/types.ts';
import type { PageId, StoreAction, StoreState } from '../state/store.ts';
import {
  ARP_GATE_MAX,
  ARP_GATE_MIN,
  ARP_OCTAVE_MAX,
  ARP_OCTAVE_MIN,
  ARP_TEMPO_MAX,
  ARP_TEMPO_MIN,
  CHANNEL_MAX,
  CHANNEL_MIN,
  EFFECT_CUTOFF_MAX,
  EFFECT_CUTOFF_MIN,
  EFFECT_PARAM_MAX,
  EFFECT_PARAM_MIN,
  KIT_PAD_MAX,
  KIT_PAD_MIN,
  MASTER_LEVEL_MAX,
  MASTER_LEVEL_MIN,
  OPERATOR_COUNT,
  PAGES,
  PITCH_BEND_RANGE_MAX,
  PITCH_BEND_RANGE_MIN,
  PRESET_SLOT_COUNT,
  SEQ_BANK_MAX,
  SEQ_BANK_MIN,
  SEQ_NOTE_MAX,
  SEQ_NOTE_MIN,
  SEQ_VELOCITY_MAX,
  SEQ_VELOCITY_MIN,
} from '../state/store.ts';

export const BUTTON_LABELS = [
  'OCT-',
  'OCT+',
  'FX',
  'SEL',
  'ENV',
  'LFO',
  'EDIT',
  'GLO',
  'HOME',
  'SAVE',
  'ARP',
  'SEQ',
  'PLAY',
  'REC',
] as const;

export const ENCODER_LABELS = [
  'SELECT',
  'ALGORITHM',
  'KNOB1',
  'KNOB2',
  'KNOB3',
  'KNOB4',
  'PRESETS',
] as const;

export type ButtonLabel = (typeof BUTTON_LABELS)[number];
export type EncoderLabel = (typeof ENCODER_LABELS)[number];

/** Documented per-page KNOB1..KNOB4 parameter names, in knob order. */
export const KNOB_MAPPING: Readonly<
  Record<PageId, readonly [string, string, string, string]>
> = {
  HOME: ['master level', 'feedback', 'transpose', 'selected operator'],
  ALGORITHM: [
    'algorithm',
    'feedback',
    'selected operator',
    'selected operator output level',
  ],
  ENV: ['R1', 'L1', 'R4', 'L4'],
  LFO: ['speed', 'delay', 'PMD', 'AMD'],
  FX: ['filter cutoff', 'reverb mix', 'delay mix', 'distortion gain'],
  GLO: ['master level', 'transpose', 'effect channel', 'pitch bend range'],
  ARP: ['mode', 'octave', 'gate', 'tempo'],
  KIT: ['kit', 'kit on/off', 'pad', 'source'],
  SEQ: ['bank', 'cursor step', 'cursor note', 'cursor velocity'],
  PRESETS: ['bank', 'slot', 'feedback', 'transpose'],
};

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function wrapInt(value: number, min: number, max: number): number {
  const span = max - min + 1;
  return ((((value - min) % span) + span) % span) + min;
}

/**
 * Pure target slot for a PRESETS-page KNOB step. KNOB1 (knob 0) moves the
 * bank and wraps 0..BANKS.length-1 while keeping the slot inside the bank;
 * KNOB2 (knob 1) moves the slot inside the bank and wraps
 * 0..SLOTS_PER_BANK-1 while keeping the bank. Other knobs leave the slot
 * unchanged.
 */
export function presetKnobTarget(
  slot: number,
  knob: number,
  delta: number,
): number {
  const bank = Math.floor(slot / SLOTS_PER_BANK);
  const slotInBank = slot % SLOTS_PER_BANK;
  if (knob === 0) {
    const nextBank = wrapInt(bank + delta, 0, BANKS.length - 1);
    return nextBank * SLOTS_PER_BANK + slotInBank;
  }
  if (knob === 1) {
    const nextSlot = wrapInt(slotInBank + delta, 0, SLOTS_PER_BANK - 1);
    return bank * SLOTS_PER_BANK + nextSlot;
  }
  return slot;
}

function stepMasterLevel(current: number, delta: number): number {
  const stepped = Math.round((current + delta * 0.05) * 100) / 100;
  return clampNumber(stepped, MASTER_LEVEL_MIN, MASTER_LEVEL_MAX);
}

function withSelectedOperator(
  state: StoreState,
  update: (op: OperatorPatch) => OperatorPatch,
): StoreAction {
  return {
    type: 'editPatch',
    value: (patch: Patch): Patch => {
      const operators = patch.operators.map((op, index) =>
        index === state.selectedOperator ? update(op) : op,
      ) as Patch['operators'];
      return { ...patch, operators };
    },
  };
}

export function knobAction(
  page: PageId,
  knob: number,
  delta: number,
  state: StoreState,
): StoreAction | null {
  switch (page) {
    case 'HOME': {
      if (knob === 0) {
        return {
          type: 'setSettings',
          value: {
            masterLevel: stepMasterLevel(
              state.settings.masterLevel,
              delta,
            ),
          },
        };
      }
      if (knob === 1) {
        return {
          type: 'setFeedback',
          value: clampInt(state.edit.feedback + delta, 0, 7),
        };
      }
      if (knob === 2) {
        return {
          type: 'editPatch',
          value: {
            transpose: clampInt(state.edit.transpose + delta, -24, 24),
          },
        };
      }
      return {
        type: 'selectOperator',
        index: wrapInt(
          state.selectedOperator + delta,
          0,
          OPERATOR_COUNT - 1,
        ),
      };
    }
    case 'ALGORITHM': {
      if (knob === 0) {
        return {
          type: 'setAlgorithm',
          value: wrapInt(state.edit.algorithm + delta, 0, 31),
        };
      }
      if (knob === 1) {
        return {
          type: 'setFeedback',
          value: clampInt(state.edit.feedback + delta, 0, 7),
        };
      }
      if (knob === 2) {
        return {
          type: 'selectOperator',
          index: wrapInt(
            state.selectedOperator + delta,
            0,
            OPERATOR_COUNT - 1,
          ),
        };
      }
      return withSelectedOperator(state, (op) => ({
        ...op,
        outputLevel: clampInt(op.outputLevel + delta, 0, 99),
      }));
    }
    case 'ENV': {
      if (knob === 0) {
        return withSelectedOperator(state, (op) => ({
          ...op,
          r1: clampInt(op.r1 + delta, 0, 99),
        }));
      }
      if (knob === 1) {
        return withSelectedOperator(state, (op) => ({
          ...op,
          l1: clampInt(op.l1 + delta, 0, 99),
        }));
      }
      if (knob === 2) {
        return withSelectedOperator(state, (op) => ({
          ...op,
          r4: clampInt(op.r4 + delta, 0, 99),
        }));
      }
      return withSelectedOperator(state, (op) => ({
        ...op,
        l4: clampInt(op.l4 + delta, 0, 99),
      }));
    }
    case 'LFO': {
      const lfo = state.edit.lfo;
      if (knob === 0) {
        return {
          type: 'editPatch',
          value: (patch) => ({
            ...patch,
            lfo: { ...patch.lfo, speed: clampInt(lfo.speed + delta, 0, 99) },
          }),
        };
      }
      if (knob === 1) {
        return {
          type: 'editPatch',
          value: (patch) => ({
            ...patch,
            lfo: { ...patch.lfo, delay: clampInt(lfo.delay + delta, 0, 99) },
          }),
        };
      }
      if (knob === 2) {
        return {
          type: 'editPatch',
          value: (patch) => ({
            ...patch,
            lfo: { ...patch.lfo, pmd: clampInt(lfo.pmd + delta, 0, 99) },
          }),
        };
      }
      return {
        type: 'editPatch',
        value: (patch) => ({
          ...patch,
          lfo: { ...patch.lfo, amd: clampInt(lfo.amd + delta, 0, 99) },
        }),
      };
    }
    case 'FX': {
      if (knob === 0) {
        return {
          type: 'setEffect',
          name: 'filter',
          value: {
            cutoff: clampNumber(
              state.effects.filter.cutoff + delta,
              EFFECT_CUTOFF_MIN,
              EFFECT_CUTOFF_MAX,
            ),
          },
        };
      }
      if (knob === 1) {
        return {
          type: 'setEffect',
          name: 'reverb',
          value: {
            mix: clampNumber(
              state.effects.reverb.mix + delta,
              EFFECT_PARAM_MIN,
              EFFECT_PARAM_MAX,
            ),
          },
        };
      }
      if (knob === 2) {
        return {
          type: 'setEffect',
          name: 'delay',
          value: {
            mix: clampNumber(
              state.effects.delay.mix + delta,
              EFFECT_PARAM_MIN,
              EFFECT_PARAM_MAX,
            ),
          },
        };
      }
      return {
        type: 'setEffect',
        name: 'distortion',
        value: {
          gain: clampNumber(
            state.effects.distortion.gain + delta,
            EFFECT_PARAM_MIN,
            EFFECT_PARAM_MAX,
          ),
        },
      };
    }
    case 'GLO': {
      if (knob === 0) {
        return {
          type: 'setSettings',
          value: {
            masterLevel: stepMasterLevel(
              state.settings.masterLevel,
              delta,
            ),
          },
        };
      }
      if (knob === 1) {
        return {
          type: 'editPatch',
          value: {
            transpose: clampInt(state.edit.transpose + delta, -24, 24),
          },
        };
      }
      if (knob === 2) {
        return {
          type: 'setSettings',
          value: {
            effectChannel: clampInt(
              state.settings.effectChannel + delta,
              CHANNEL_MIN,
              CHANNEL_MAX,
            ),
          },
        };
      }
      return {
        type: 'setSettings',
        value: {
          pitchBendRange: clampInt(
            state.settings.pitchBendRange + delta,
            PITCH_BEND_RANGE_MIN,
            PITCH_BEND_RANGE_MAX,
          ),
        },
      };
    }
    case 'ARP': {
      if (knob === 0) {
        const index = ARP_MODES.indexOf(state.settings.arp.mode);
        const next = wrapInt(index + delta, 0, ARP_MODES.length - 1);
        const mode = ARP_MODES[next];
        return { type: 'setArp', value: { mode } };
      }
      if (knob === 1) {
        return {
          type: 'setArp',
          value: {
            octave: clampInt(
              state.settings.arp.octave + delta,
              ARP_OCTAVE_MIN,
              ARP_OCTAVE_MAX,
            ),
          },
        };
      }
      if (knob === 2) {
        return {
          type: 'setArp',
          value: {
            gate: clampInt(
              state.settings.arp.gate + delta,
              ARP_GATE_MIN,
              ARP_GATE_MAX,
            ),
          },
        };
      }
      return {
        type: 'setArp',
        value: {
          tempo: clampInt(
            state.settings.arp.tempo + delta * 5,
            ARP_TEMPO_MIN,
            ARP_TEMPO_MAX,
          ),
        },
      };
    }
    case 'SEQ': {
      const cursor = state.transport.cursor;
      const bank = state.settings.seq.bank === 0 ? 0 : 1;
      const step = state.settings.seq.banks[bank][cursor];
      if (knob === 0) {
        return {
          type: 'setSeqBank',
          bank: clampInt(
            state.settings.seq.bank + delta,
            SEQ_BANK_MIN,
            SEQ_BANK_MAX,
          ),
        };
      }
      if (knob === 1) {
        return {
          type: 'setCursor',
          index: wrapInt(cursor + delta, 0, SEQ_STEPS - 1),
        };
      }
      if (knob === 2) {
        // The rest sits one below note 0 at the bottom of the range.
        const current = step.note === null ? SEQ_NOTE_MIN - 1 : step.note;
        const next = clampInt(current + delta, SEQ_NOTE_MIN - 1, SEQ_NOTE_MAX);
        return {
          type: 'setSeqStep',
          index: cursor,
          note: next < SEQ_NOTE_MIN ? null : next,
          velocity: step.velocity,
        };
      }
      return {
        type: 'setSeqStep',
        index: cursor,
        note: step.note,
        velocity: clampInt(
          step.velocity + delta,
          SEQ_VELOCITY_MIN,
          SEQ_VELOCITY_MAX,
        ),
      };
    }
    case 'PRESETS': {
      // KNOB1 (bank) and KNOB2 (slot in bank) are handled in stepKnob
      // through presetKnobTarget so the wrap rules live in one place.
      if (knob === 2) {
        return {
          type: 'setFeedback',
          value: clampInt(state.edit.feedback + delta, 0, 7),
        };
      }
      if (knob === 3) {
        return {
          type: 'editPatch',
          value: {
            transpose: clampInt(state.edit.transpose + delta, -24, 24),
          },
        };
      }
      return null;
    }
    case 'KIT': {
      if (knob === 0) {
        const index = DRUM_KITS.findIndex(
          (kit) => kit.id === state.kit.activeKitId,
        );
        const next = wrapInt(
          (index < 0 ? 0 : index) + delta,
          0,
          DRUM_KITS.length - 1,
        );
        return { type: 'selectKit', kitId: DRUM_KITS[next].id };
      }
      if (knob === 1) {
        // Any step (up or down) flips the kit on/off state.
        return { type: 'setKitOn', on: !state.kit.on };
      }
      if (knob === 2) {
        return {
          type: 'selectPad',
          padIndex: wrapInt(
            state.kit.padIndex + delta,
            KIT_PAD_MIN,
            KIT_PAD_MAX,
          ),
        };
      }
      // KNOB4 (pad source) is a no-op in this slice.
      return null;
    }
  }
}

interface EncoderRange {
  value: number;
  min: number;
  max: number;
}

/** Current value and limits of one per-page KNOB, for the slider ARIA state. */
function knobRange(page: PageId, knob: number, state: StoreState): EncoderRange {
  const op = state.edit.operators[state.selectedOperator];
  switch (page) {
    case 'HOME':
      if (knob === 0) {
        return {
          value: state.settings.masterLevel,
          min: MASTER_LEVEL_MIN,
          max: MASTER_LEVEL_MAX,
        };
      }
      if (knob === 1) return { value: state.edit.feedback, min: 0, max: 7 };
      if (knob === 2) return { value: state.edit.transpose, min: -24, max: 24 };
      return { value: state.selectedOperator, min: 0, max: OPERATOR_COUNT - 1 };
    case 'ALGORITHM':
      if (knob === 0) return { value: state.edit.algorithm, min: 0, max: 31 };
      if (knob === 1) return { value: state.edit.feedback, min: 0, max: 7 };
      if (knob === 2) {
        return { value: state.selectedOperator, min: 0, max: OPERATOR_COUNT - 1 };
      }
      return { value: op.outputLevel, min: 0, max: 99 };
    case 'ENV':
      if (knob === 0) return { value: op.r1, min: 0, max: 99 };
      if (knob === 1) return { value: op.l1, min: 0, max: 99 };
      if (knob === 2) return { value: op.r4, min: 0, max: 99 };
      return { value: op.l4, min: 0, max: 99 };
    case 'LFO': {
      const lfo = state.edit.lfo;
      if (knob === 0) return { value: lfo.speed, min: 0, max: 99 };
      if (knob === 1) return { value: lfo.delay, min: 0, max: 99 };
      if (knob === 2) return { value: lfo.pmd, min: 0, max: 99 };
      return { value: lfo.amd, min: 0, max: 99 };
    }
    case 'FX':
      if (knob === 0) {
        return {
          value: state.effects.filter.cutoff,
          min: EFFECT_CUTOFF_MIN,
          max: EFFECT_CUTOFF_MAX,
        };
      }
      if (knob === 1) {
        return {
          value: state.effects.reverb.mix,
          min: EFFECT_PARAM_MIN,
          max: EFFECT_PARAM_MAX,
        };
      }
      if (knob === 2) {
        return {
          value: state.effects.delay.mix,
          min: EFFECT_PARAM_MIN,
          max: EFFECT_PARAM_MAX,
        };
      }
      return {
        value: state.effects.distortion.gain,
        min: EFFECT_PARAM_MIN,
        max: EFFECT_PARAM_MAX,
      };
    case 'GLO':
      if (knob === 0) {
        return {
          value: state.settings.masterLevel,
          min: MASTER_LEVEL_MIN,
          max: MASTER_LEVEL_MAX,
        };
      }
      if (knob === 1) return { value: state.edit.transpose, min: -24, max: 24 };
      if (knob === 2) {
        return {
          value: state.settings.effectChannel,
          min: CHANNEL_MIN,
          max: CHANNEL_MAX,
        };
      }
      return {
        value: state.settings.pitchBendRange,
        min: PITCH_BEND_RANGE_MIN,
        max: PITCH_BEND_RANGE_MAX,
      };
    case 'ARP': {
      const arp = state.settings.arp;
      if (knob === 0) {
        const index = ARP_MODES.indexOf(arp.mode);
        return {
          value: index < 0 ? 0 : index,
          min: 0,
          max: ARP_MODES.length - 1,
        };
      }
      if (knob === 1) {
        return {
          value: arp.octave,
          min: ARP_OCTAVE_MIN,
          max: ARP_OCTAVE_MAX,
        };
      }
      if (knob === 2) {
        return { value: arp.gate, min: ARP_GATE_MIN, max: ARP_GATE_MAX };
      }
      return { value: arp.tempo, min: ARP_TEMPO_MIN, max: ARP_TEMPO_MAX };
    }
    case 'SEQ': {
      const bank = state.settings.seq.bank === 0 ? 0 : 1;
      const cursor = state.transport.cursor;
      const step = state.settings.seq.banks[bank][cursor];
      if (knob === 0) {
        return { value: bank, min: SEQ_BANK_MIN, max: SEQ_BANK_MAX };
      }
      if (knob === 1) return { value: cursor, min: 0, max: SEQ_STEPS - 1 };
      if (knob === 2) {
        return {
          value: step.note === null ? SEQ_NOTE_MIN - 1 : step.note,
          min: SEQ_NOTE_MIN - 1,
          max: SEQ_NOTE_MAX,
        };
      }
      return {
        value: step.velocity,
        min: SEQ_VELOCITY_MIN,
        max: SEQ_VELOCITY_MAX,
      };
    }
    case 'PRESETS': {
      const bank = Math.floor(state.selectedSlot / SLOTS_PER_BANK);
      if (knob === 0) return { value: bank, min: 0, max: BANKS.length - 1 };
      if (knob === 1) {
        return {
          value: state.selectedSlot % SLOTS_PER_BANK,
          min: 0,
          max: SLOTS_PER_BANK - 1,
        };
      }
      if (knob === 2) return { value: state.edit.feedback, min: 0, max: 7 };
      return { value: state.edit.transpose, min: -24, max: 24 };
    }
    case 'KIT': {
      if (knob === 0) {
        const index = DRUM_KITS.findIndex(
          (kit) => kit.id === state.kit.activeKitId,
        );
        return {
          value: index < 0 ? 0 : index,
          min: 0,
          max: DRUM_KITS.length - 1,
        };
      }
      if (knob === 1) {
        return { value: state.kit.on ? 1 : 0, min: 0, max: 1 };
      }
      if (knob === 2) {
        return { value: state.kit.padIndex, min: KIT_PAD_MIN, max: KIT_PAD_MAX };
      }
      return { value: 0, min: 0, max: 0 };
    }
  }
}

const MOUSE_DRAG_STEP_PX = 6;
const TOUCH_DRAG_STEP_PX = 3;

/** CSS pixels of vertical drag per encoder step for a pointer type. */
export function dragStepPx(pointerType: string): number {
  return pointerType === 'touch' || pointerType === 'pen'
    ? TOUCH_DRAG_STEP_PX
    : MOUSE_DRAG_STEP_PX;
}

interface EncoderProps extends EncoderRange {
  label: EncoderLabel;
  onStep: (delta: number) => void;
  onClick: () => void;
}

function Encoder({ label, value, min, max, onStep, onClick }: EncoderProps) {
  const dialRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    pointerType: string;
    lastY: number;
    remainder: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      lastY: event.clientY,
      remainder: 0,
      moved: false,
    };
    suppressClickRef.current = false;
  };

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;
    const dy = drag.lastY - event.clientY;
    drag.lastY = event.clientY;
    drag.remainder += dy;
    const stepPx = dragStepPx(drag.pointerType);
    const steps = Math.trunc(drag.remainder / stepPx);
    if (steps !== 0) {
      drag.remainder -= steps * stepPx;
      drag.moved = true;
      onStep(steps);
    }
  };

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    suppressClickRef.current = drag.moved;
    dragRef.current = null;
  };

  const handleClick = (): void => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onClick();
  };

  const handleKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ): void => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault();
      onStep(1);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault();
      onStep(-1);
    }
  };

  // Native non-passive listener so preventDefault() stops the page scrolling
  // while the pointer is over an encoder; React's onWheel is passive.
  useEffect(() => {
    const dial = dialRef.current;
    if (dial === null) return;
    const handleWheel = (event: WheelEvent): void => {
      event.preventDefault();
      if (event.deltaY < 0) onStep(1);
      else if (event.deltaY > 0) onStep(-1);
    };
    dial.addEventListener('wheel', handleWheel, { passive: false });
    return () => dial.removeEventListener('wheel', handleWheel);
  }, [onStep]);

  return (
    <div className="fm1-encoder">
      <button
        ref={dialRef}
        type="button"
        role="slider"
        className="fm1-encoder-dial"
        data-control={label}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      />
      <span className="fm1-encoder-label" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}

export interface ControlsProps {
  state: StoreState;
  dispatch: (action: StoreAction) => void;
  onOctaveShift: (delta: number) => void;
  /** Called after PLAY toggles store transport so App can mirror it to the engine. */
  onTogglePlay?: () => void;
}

export function Controls({
  state,
  dispatch,
  onOctaveShift,
  onTogglePlay,
}: ControlsProps) {
  const playing = state.transport.playing;
  const recording = state.transport.recording;
  const stepPage = (delta: number): void => {
    const index = PAGES.indexOf(state.page);
    const nextIndex =
      (((index + delta) % PAGES.length) + PAGES.length) % PAGES.length;
    dispatch({ type: 'setPage', page: PAGES[nextIndex] });
  };

  const stepAlgorithm = (delta: number): void => {
    dispatch({
      type: 'setAlgorithm',
      value: wrapInt(state.edit.algorithm + delta, 0, 31),
    });
  };

  const stepPreset = (delta: number): void => {
    dispatch({
      type: 'selectPreset',
      slot: wrapInt(
        state.selectedSlot + delta,
        0,
        PRESET_SLOT_COUNT - 1,
      ),
    });
  };

  const stepKnob = (knob: number, delta: number): void => {
    if (state.page === 'PRESETS' && (knob === 0 || knob === 1)) {
      dispatch({
        type: 'selectPreset',
        slot: presetKnobTarget(state.selectedSlot, knob, delta),
      });
      return;
    }
    const action = knobAction(state.page, knob, delta, state);
    if (action !== null) dispatch(action);
  };

  const handleButton = (label: ButtonLabel): void => {
    switch (label) {
      case 'OCT-':
        onOctaveShift(-1);
        break;
      case 'OCT+':
        onOctaveShift(1);
        break;
      case 'FX':
      case 'ENV':
      case 'LFO':
      case 'GLO':
      case 'HOME':
      case 'ARP':
      case 'SEQ':
        dispatch({ type: 'setPage', page: label });
        break;
      case 'SEL':
        stepPage(1);
        break;
      case 'EDIT':
        dispatch({ type: 'setPage', page: 'ENV' });
        break;
      case 'SAVE':
        dispatch({ type: 'saveUserPreset' });
        break;
      case 'PLAY':
        dispatch({ type: 'togglePlay' });
        onTogglePlay?.();
        break;
      case 'REC':
        dispatch({ type: 'toggleRecord' });
        break;
    }
  };

  return (
    <div className="fm1-controls">
      <div className="fm1-buttons">
        {BUTTON_LABELS.map((label) => {
          const pressed =
            label === 'PLAY' ? playing : label === 'REC' ? recording : null;
          const className =
            pressed === true ? 'fm1-button fm1-button--active' : 'fm1-button';
          return (
            <button
              key={label}
              type="button"
              className={className}
              data-control={label}
              aria-label={label}
              aria-pressed={pressed === null ? undefined : pressed}
              onClick={() => handleButton(label)}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div className="fm1-encoders">
        <Encoder
          label="SELECT"
          value={Math.max(0, PAGES.indexOf(state.page))}
          min={0}
          max={PAGES.length - 1}
          onStep={stepPage}
          onClick={() => stepPage(1)}
        />
        <Encoder
          label="ALGORITHM"
          value={state.edit.algorithm}
          min={0}
          max={31}
          onStep={stepAlgorithm}
          onClick={() => {
            dispatch({ type: 'setPage', page: 'ALGORITHM' });
            stepAlgorithm(1);
          }}
        />
        <Encoder
          label="KNOB1"
          {...knobRange(state.page, 0, state)}
          onStep={(delta) => stepKnob(0, delta)}
          onClick={() => stepKnob(0, 1)}
        />
        <Encoder
          label="KNOB2"
          {...knobRange(state.page, 1, state)}
          onStep={(delta) => stepKnob(1, delta)}
          onClick={() => stepKnob(1, 1)}
        />
        <Encoder
          label="KNOB3"
          {...knobRange(state.page, 2, state)}
          onStep={(delta) => stepKnob(2, delta)}
          onClick={() => stepKnob(2, 1)}
        />
        <Encoder
          label="KNOB4"
          {...knobRange(state.page, 3, state)}
          onStep={(delta) => stepKnob(3, delta)}
          onClick={() => stepKnob(3, 1)}
        />
        <Encoder
          label="PRESETS"
          value={state.selectedSlot}
          min={0}
          max={PRESET_SLOT_COUNT - 1}
          onStep={stepPreset}
          onClick={() => {
            dispatch({ type: 'setPage', page: 'PRESETS' });
            stepPreset(1);
          }}
        />
      </div>
    </div>
  );
}
