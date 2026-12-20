// The FM-1 device surface: LCD, controls (14 buttons + 7 encoders) and the
// 27-key row. Presentation only; App owns the store, engine and held notes.

import type { StoreAction, StoreState } from '../state/store.ts';
import { Controls } from './Controls.tsx';
import { Keys } from './Keys.tsx';
import { Lcd } from './Lcd.tsx';

export interface DeviceProps {
  state: StoreState;
  dispatch: (action: StoreAction) => void;
  voiceCount: number;
  /** Last MIDI note name shown on HOME; defaults to '--'. */
  lastNote?: string;
  onNoteOn: (note: number, velocity: number) => void;
  onNoteOff: (note: number) => void;
  heldNotes?: ReadonlySet<number>;
  /** Laptop keyboard base octave. */
  octave: number;
  onOctaveShift: (delta: number) => void;
  onTogglePlay?: () => void;
  /** Recording ids whose PCM is not loaded; their pads show the kit fallback. */
  missingRecordings?: ReadonlySet<string>;
  /** Select a preset slot from its row button on PRESETS. */
  onSelectSlot?: (slot: number) => void;
  /** Move by whole banks with the PRESETS page bank buttons. */
  onBank?: (delta: number) => void;
  /** Select a kit from its row button on KIT. */
  onSelectKit?: (kitId: string) => void;
  /** Select a pad from its cell button on KIT. */
  onSelectPad?: (padIndex: number) => void;
  /** Toggle kit mode from the KIT page button. */
  onToggleKit?: () => void;
}

export function Device({
  state,
  dispatch,
  voiceCount,
  lastNote,
  onNoteOn,
  onNoteOff,
  heldNotes,
  octave,
  onOctaveShift,
  onTogglePlay,
  missingRecordings,
  onSelectSlot,
  onBank,
  onSelectKit,
  onSelectPad,
  onToggleKit,
}: DeviceProps) {
  const recordingNames = Object.fromEntries(
    state.recordings
      .filter((recording) => missingRecordings?.has(recording.id) !== true)
      .map((recording) => [recording.id, recording.name]),
  );
  return (
    <div className="fm1-device">
      <Lcd
        page={state.page}
        state={state}
        voiceCount={voiceCount}
        lastNote={lastNote}
        missingRecordings={missingRecordings}
        onSelectSlot={onSelectSlot}
        onBank={onBank}
        onSelectKit={onSelectKit}
        onSelectPad={onSelectPad}
        onToggleKit={onToggleKit}
      />
      <Controls
        state={state}
        dispatch={dispatch}
        onOctaveShift={onOctaveShift}
        onTogglePlay={onTogglePlay}
      />
      <Keys
        onNoteOn={onNoteOn}
        onNoteOff={onNoteOff}
        octave={octave}
        heldNotes={heldNotes}
        kit={{ ...state.kit, recordingNames }}
        onSelectPad={(padIndex) => dispatch({ type: 'selectPad', padIndex })}
      />
    </div>
  );
}
