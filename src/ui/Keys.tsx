// 27-key keyboard for the FM-1 device: F3 (MIDI 53) to G5 (MIDI 79),
// C4 = MIDI 60. Research Q4: the hardware keys carry ids 14..40 with
// key id 21 = C4, which is the 8th key of the 27-key span.
//
// Pointer/touch presses derive velocity from the vertical position on the
// key (top = 127, bottom = 1) and release on pointerup, pointercancel and
// pointerleave. A focused key plays on Enter or Space (keydown) and releases
// on keyup (or blur) at the fixed laptop-key velocity. Laptop keyboard rows
// Z-M and Q-P (plus the sharp digits) play from the base octave chosen with
// OCT-/OCT+ in Controls.

import { useLayoutEffect, useRef } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';

/** First key on the device: F3 = MIDI 53. */
export const FIRST_KEY_NOTE = 53;
/** Last key on the device: G5 = MIDI 79. */
export const LAST_KEY_NOTE = 79;
/** 27 semitones from F3 to G5 inclusive. */
export const KEY_NOTE_COUNT = LAST_KEY_NOTE - FIRST_KEY_NOTE + 1;
/** Fixed velocity for laptop keyboard notes. */
export const LAPTOP_KEY_VELOCITY = 100;

/** All 27 MIDI notes on the device keyboard, low to high. */
export const KEY_NOTES: readonly number[] = Array.from(
  { length: KEY_NOTE_COUNT },
  (_unused, index) => FIRST_KEY_NOTE + index,
);

const NOTE_NAMES = [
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

const BLACK_PITCH_CLASSES: ReadonlySet<number> = new Set([1, 3, 6, 8, 10]);

/** Standard MIDI note name with C4 = 60, e.g. 53 -> F3, 60 -> C4. */
export function noteName(note: number): string {
  const rounded = Math.round(note);
  const pitchClass = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return `${NOTE_NAMES[pitchClass] ?? 'C'}${octave}`;
}

function isBlackKey(note: number): boolean {
  return BLACK_PITCH_CLASSES.has(((note % 12) + 12) % 12);
}

/** Semitone offset from the base C for each laptop key, lower row then upper. */
export const LAPTOP_KEY_SEMITONES: Readonly<Record<string, number>> = {
  z: 0,
  s: 1,
  x: 2,
  d: 3,
  c: 4,
  v: 5,
  g: 6,
  b: 7,
  h: 8,
  n: 9,
  j: 10,
  m: 11,
  q: 12,
  '2': 13,
  w: 14,
  '3': 15,
  e: 16,
  r: 17,
  '5': 18,
  t: 19,
  '6': 20,
  y: 21,
  '7': 22,
  u: 23,
  i: 24,
  '9': 25,
  o: 26,
  '0': 27,
  p: 28,
};

/** MIDI note of the base C for a keyboard octave (C4 = 60 at octave 4). */
export function baseNoteForOctave(octave: number): number {
  return (octave + 1) * 12;
}

interface WhiteKeyLayout {
  note: number;
}

interface BlackKeyLayout {
  note: number;
  leftPercent: number;
  widthPercent: number;
}

interface KeyLayout {
  whites: readonly WhiteKeyLayout[];
  blacks: readonly BlackKeyLayout[];
}

function buildKeyLayout(): KeyLayout {
  const whiteCount = KEY_NOTES.filter((note) => !isBlackKey(note)).length;
  const whiteWidth = 100 / whiteCount;
  const blackWidth = whiteWidth * 0.6;
  const whites: WhiteKeyLayout[] = [];
  const blacks: BlackKeyLayout[] = [];
  let whitesSoFar = 0;
  for (const note of KEY_NOTES) {
    if (isBlackKey(note)) {
      blacks.push({
        note,
        leftPercent: whitesSoFar * whiteWidth - blackWidth / 2,
        widthPercent: blackWidth,
      });
    } else {
      whites.push({ note });
      whitesSoFar += 1;
    }
  }
  return { whites, blacks };
}

const KEY_LAYOUT = buildKeyLayout();

const EMPTY_HELD: ReadonlySet<number> = new Set();

export interface KeysProps {
  onNoteOn: (note: number, velocity: number) => void;
  onNoteOff: (note: number) => void;
  /** Base octave for the laptop keyboard (octave 4 means Z = C4 = 60). */
  octave: number;
  /** Notes currently held, used for aria-pressed visual feedback. */
  heldNotes?: ReadonlySet<number>;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function Keys({
  onNoteOn,
  onNoteOff,
  octave,
  heldNotes = EMPTY_HELD,
}: KeysProps) {
  const activePointersRef = useRef<Map<number, number>>(new Map());
  const pressedKeysRef = useRef<Map<string, number>>(new Map());
  const keyboardNotesRef = useRef<Set<number>>(new Set());

  // Layout effect so the window keyboard listener is attached in the same
  // task the keys commit; a fast key press cannot race a pending passive effect.
  useLayoutEffect(() => {
    const pressed = pressedKeysRef.current;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (isEditableTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (!Object.hasOwn(LAPTOP_KEY_SEMITONES, key)) return;
      const semitone = LAPTOP_KEY_SEMITONES[key];
      if (semitone === undefined) return;
      if (pressed.has(key)) return;
      const note = baseNoteForOctave(octave) + semitone;
      if (note < 0 || note > 127) return;
      event.preventDefault();
      pressed.set(key, note);
      onNoteOn(note, LAPTOP_KEY_VELOCITY);
    };
    const handleKeyUp = (event: KeyboardEvent): void => {
      const key = event.key.toLowerCase();
      const note = pressed.get(key);
      if (note === undefined) return;
      pressed.delete(key);
      onNoteOff(note);
    };
    const releasePressed = (): void => {
      if (pressed.size === 0) return;
      const notes = [...pressed.values()];
      pressed.clear();
      for (const note of notes) onNoteOff(note);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', releasePressed);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', releasePressed);
      releasePressed();
    };
  }, [octave, onNoteOn, onNoteOff]);

  const handlePointerDown = (
    note: number,
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (activePointersRef.current.has(note)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const depth =
      rect.height > 0
        ? Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
        : 0.5;
    // Higher on the key is harder: top = 127, bottom = 1.
    const velocity = Math.min(
      127,
      Math.max(1, Math.round(1 + (1 - depth) * 126)),
    );
    activePointersRef.current.set(note, event.pointerId);
    onNoteOn(note, velocity);
  };

  const handlePointerRelease = (
    note: number,
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void => {
    const pointerId = activePointersRef.current.get(note);
    if (pointerId === undefined || pointerId !== event.pointerId) return;
    activePointersRef.current.delete(note);
    onNoteOff(note);
  };

  const handleKeyDown = (
    note: number,
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (event.repeat) return;
    if (keyboardNotesRef.current.has(note)) return;
    keyboardNotesRef.current.add(note);
    onNoteOn(note, LAPTOP_KEY_VELOCITY);
  };

  const handleKeyUp = (
    note: number,
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!keyboardNotesRef.current.has(note)) return;
    keyboardNotesRef.current.delete(note);
    onNoteOff(note);
  };

  const handleBlur = (note: number): void => {
    if (!keyboardNotesRef.current.has(note)) return;
    keyboardNotesRef.current.delete(note);
    onNoteOff(note);
  };

  const keyHandlers = (note: number) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) =>
      handlePointerDown(note, event),
    onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) =>
      handlePointerRelease(note, event),
    onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) =>
      handlePointerRelease(note, event),
    onPointerLeave: (event: ReactPointerEvent<HTMLButtonElement>) =>
      handlePointerRelease(note, event),
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) =>
      handleKeyDown(note, event),
    onKeyUp: (event: ReactKeyboardEvent<HTMLButtonElement>) =>
      handleKeyUp(note, event),
    onBlur: () => handleBlur(note),
  });

  return (
    <div className="fm1-key-row" role="group" aria-label="Keys F3 to G5">
      {KEY_LAYOUT.whites.map(({ note }) => (
        <button
          key={note}
          type="button"
          className="fm1-key"
          data-note={note}
          aria-label={noteName(note)}
          aria-pressed={heldNotes.has(note)}
          {...keyHandlers(note)}
        />
      ))}
      {KEY_LAYOUT.blacks.map(({ note, leftPercent, widthPercent }) => (
        <button
          key={note}
          type="button"
          className="fm1-key fm1-key--black"
          data-note={note}
          aria-label={noteName(note)}
          aria-pressed={heldNotes.has(note)}
          style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
          {...keyHandlers(note)}
        />
      ))}
    </div>
  );
}
