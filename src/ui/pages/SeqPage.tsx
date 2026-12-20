// SEQ page of the LCD: the active bank, its 16 step cells with a MIDI note
// name (C4 = 60) or "-" for a rest, the cursor, the two-bank switch
// indicator and the PLAY / REC indicators. English labels only.

import { SEQ_BANKS, SEQ_STEPS } from '../../engine/seq.ts';
import type { SeqStep } from '../../engine/types.ts';
import type { StoreState } from '../../state/store.ts';

const MIDI_NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

/** Standard MIDI note name with C4 = 60 (the FM-1's C4 is the same). */
export function midiNoteName(note: number): string {
  const index = ((Math.round(note) % 12) + 12) % 12;
  const octave = Math.floor(Math.round(note) / 12) - 1;
  return `${MIDI_NOTE_NAMES[index]}${octave}`;
}

/** Step cell text: the note name, or "-" when the step is a rest. */
export function stepLabel(step: SeqStep): string {
  return step.note === null ? '-' : midiNoteName(step.note);
}

export interface SeqPageProps {
  state: StoreState;
}

const BANK_NUMBERS: readonly number[] = Array.from(
  { length: SEQ_BANKS },
  (_unused, index) => index + 1,
);

export function SeqPage({ state }: SeqPageProps) {
  const seq = state.settings.seq;
  const transport = state.transport;
  const bankNumber = Math.min(SEQ_BANKS, Math.max(1, transport.bank + 1));
  const activeBank = seq.banks[transport.bank === 0 ? 0 : 1];
  const steps = activeBank.slice(0, SEQ_STEPS);
  const cursor = Math.min(SEQ_STEPS - 1, Math.max(0, transport.cursor));
  const playing = transport.playing;
  const recording = transport.recording;
  return (
    <section
      className="fm1-page fm1-seq"
      data-page="SEQ"
      data-playing={playing ? 'true' : 'false'}
      data-recording={recording ? 'true' : 'false'}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">SEQ</h2>
        <span className="fm1-badge" data-field="bank">
          Bank {bankNumber}/{SEQ_BANKS}
        </span>
      </header>
      <ol className="fm1-bank-list" data-bank-count={SEQ_BANKS}>
        {BANK_NUMBERS.map((bank) => (
          <li
            key={bank}
            className="fm1-label"
            data-bank-switch={bank}
            data-active={bank === bankNumber ? 'true' : 'false'}
          >
            {bank}
          </li>
        ))}
      </ol>
      <div className="fm1-field">
        <span className="fm1-label">Cursor</span>
        <span className="fm1-value" data-field="cursor">
          {cursor + 1}
        </span>
        <span className="fm1-badge" data-field="play" data-on={playing ? 'true' : 'false'}>
          {playing ? 'PLAY ON' : 'PLAY OFF'}
        </span>
        <span className="fm1-badge" data-field="rec" data-on={recording ? 'true' : 'false'}>
          {recording ? 'REC ON' : 'REC OFF'}
        </span>
      </div>
      <ol className="fm1-op-list fm1-step-list" data-step-count={SEQ_STEPS}>
        {steps.map((step, index) => (
          <li
            key={index}
            className="fm1-field fm1-step"
            data-step={index + 1}
            data-note={step.note === null ? 'rest' : step.note}
            data-cursor={index === cursor ? 'true' : 'false'}
          >
            <span className="fm1-label">{index + 1}</span>{' '}
            <span className="fm1-value">{stepLabel(step)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
