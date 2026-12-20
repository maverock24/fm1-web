// App wiring for fm1-web: creates the store once from persisted state,
// persists changes, boots the audio engine lazily on the first gesture,
// forwards patch/effects/arp/seq/settings and notes/transport to the engine,
// and renders the device, a status line and a laptop-keyboard hint.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { Engine } from './audio/engine.ts';
import { createEngine } from './audio/engine.ts';
import { applyMidiAction } from './midi/apply.ts';
import { parseMidi } from './midi/midi.ts';
import type { MidiMessageHandler } from './midi/midi.ts';
import { MidiPanel } from './midi/MidiPanel.tsx';
import { loadState, saveState } from './state/persistence.ts';
import type { StorageLike } from './state/persistence.ts';
import { createInitialState, createStore } from './state/store.ts';
import type { StoreState } from './state/store.ts';
import { Device } from './ui/Device.tsx';
import { noteName } from './ui/Keys.tsx';

/** Twelve-voice polyphony (research Q3), the engine's active-voice budget. */
const MAX_VOICES = 12;
const KEYBOARD_OCTAVE_MIN = 0;
const KEYBOARD_OCTAVE_MAX = 8;
const DEFAULT_KEYBOARD_OCTAVE = 4;

type EngineStatus = 'idle' | 'starting' | 'running' | 'error';

function browserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function persistedChanged(prev: StoreState, next: StoreState): boolean {
  return (
    prev.edit !== next.edit ||
    prev.userPresets !== next.userPresets ||
    prev.settings !== next.settings ||
    prev.effects !== next.effects
  );
}

function syncEngine(engine: Engine, prev: StoreState, next: StoreState): void {
  if (prev.edit !== next.edit) engine.setPatch(next.edit);
  if (prev.effects !== next.effects) engine.setEffects(next.effects);
  if (prev.settings.arp !== next.settings.arp) engine.setArp(next.settings.arp);
  if (prev.settings.seq !== next.settings.seq) engine.setSeq(next.settings.seq);
  if (prev.settings.masterLevel !== next.settings.masterLevel) {
    engine.send({ type: 'setMaster', level: next.settings.masterLevel });
  }
}

/** Pitch bend readout: signed semitones with two decimals, e.g. '+0.00 st'. */
function formatBend(semitones: number): string {
  const magnitude = Math.abs(semitones).toFixed(2);
  return `${semitones >= 0 ? '+' : '-'}${magnitude} st`;
}

export default function App() {
  const [storage] = useState<StorageLike | null>(() => browserStorage());
  const [store] = useState(() => {
    const base = createInitialState();
    if (storage === null) return createStore(base);
    const loaded = loadState(storage);
    return createStore({ ...base, ...loaded.state });
  });
  const [engine] = useState<Engine>(() => createEngine());

  const state = useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getState,
  );

  const [heldNotes, setHeldNotes] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const heldRef = useRef<Map<number, number>>(new Map());
  const [sustainedNotes, setSustainedNotes] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const sustainedRef = useRef<Set<number>>(new Set());
  const sustainOnRef = useRef(false);
  const [lastNote, setLastNote] = useState<number | null>(null);
  const [lastBend, setLastBend] = useState(0);
  const [octave, setOctave] = useState(DEFAULT_KEYBOARD_OCTAVE);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const [recording, setRecording] = useState(false);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('idle');
  const [engineError, setEngineError] = useState('');
  const engineRunningRef = useRef(false);
  const engineStartingRef = useRef(false);

  const ensureEngine = useCallback((): void => {
    if (engineRunningRef.current || engineStartingRef.current) return;
    engineStartingRef.current = true;
    setEngineStatus('starting');
    void engine
      .start()
      .then(() => {
        engineStartingRef.current = false;
        engineRunningRef.current = true;
        setEngineStatus('running');
        const current = store.getState();
        engine.setPatch(current.edit);
        engine.setEffects(current.effects);
        engine.setArp(current.settings.arp);
        engine.setSeq(current.settings.seq);
        engine.send({ type: 'setMaster', level: current.settings.masterLevel });
        engine.transport(playingRef.current);
        for (const [note, velocity] of heldRef.current) {
          engine.noteOn(note, velocity);
        }
      })
      .catch((err: unknown) => {
        engineStartingRef.current = false;
        engineRunningRef.current = false;
        setEngineStatus('error');
        setEngineError(err instanceof Error ? err.message : String(err));
      });
  }, [engine, store]);

  const handleNoteOn = useCallback(
    (note: number, velocity: number): void => {
      ensureEngine();
      const next = new Map(heldRef.current);
      next.set(note, velocity);
      heldRef.current = next;
      setHeldNotes(new Set(next.keys()));
      if (sustainedRef.current.has(note)) {
        const nextSustained = new Set(sustainedRef.current);
        nextSustained.delete(note);
        sustainedRef.current = nextSustained;
        setSustainedNotes(new Set(nextSustained));
      }
      engine.noteOn(note, velocity);
    },
    [engine, ensureEngine],
  );

  // A note released while sustain (CC64) is on stays counted until the pedal
  // is released; the engine receives the same note-off and sustain messages.
  const handleNoteOff = useCallback(
    (note: number): void => {
      if (heldRef.current.has(note)) {
        const next = new Map(heldRef.current);
        next.delete(note);
        heldRef.current = next;
        setHeldNotes(new Set(next.keys()));
      }
      if (sustainOnRef.current) {
        if (!sustainedRef.current.has(note)) {
          const nextSustained = new Set(sustainedRef.current);
          nextSustained.add(note);
          sustainedRef.current = nextSustained;
          setSustainedNotes(new Set(nextSustained));
        }
      } else if (sustainedRef.current.has(note)) {
        const nextSustained = new Set(sustainedRef.current);
        nextSustained.delete(note);
        sustainedRef.current = nextSustained;
        setSustainedNotes(new Set(nextSustained));
      }
      engine.noteOff(note);
    },
    [engine],
  );

  const handleSustain = useCallback(
    (value: number): void => {
      const on = value >= 64;
      sustainOnRef.current = on;
      engine.send({ type: 'sustain', value });
      if (!on && sustainedRef.current.size > 0) {
        sustainedRef.current = new Set();
        setSustainedNotes(new Set());
      }
    },
    [engine],
  );

  const handleMidiMessage = useCallback<MidiMessageHandler>(
    (data: Uint8Array | number[]): void => {
      const current = store.getState();
      const action = parseMidi(data, {
        midiChannel: current.settings.midiChannel,
        effectChannel: current.settings.effectChannel,
        pitchBendRange: current.settings.pitchBendRange,
      });
      if (action === null) return;
      if (action.type === 'noteOn') setLastNote(action.note);
      if (action.type === 'pitchBend') setLastBend(action.semitones);
      const forward = applyMidiAction(action, store.dispatch);
      if (forward === null) return;
      switch (forward.type) {
        case 'noteOn':
          handleNoteOn(forward.note, forward.velocity);
          break;
        case 'noteOff':
          handleNoteOff(forward.note);
          break;
        case 'sustain':
          handleSustain(forward.value);
          break;
        case 'pitchBend':
          engine.pitchBend(forward.semitones);
          break;
        case 'cc':
          // CC1 on the MIDI channel is the mod wheel.
          if (forward.controller === 1) engine.modWheel(forward.value);
          break;
      }
    },
    [store, engine, handleNoteOn, handleNoteOff, handleSustain],
  );

  const handleOctaveShift = useCallback((delta: number): void => {
    setOctave((prev) =>
      Math.min(KEYBOARD_OCTAVE_MAX, Math.max(KEYBOARD_OCTAVE_MIN, prev + delta)),
    );
  }, []);

  const handleTogglePlay = useCallback((): void => {
    ensureEngine();
    const next = !playingRef.current;
    playingRef.current = next;
    setPlaying(next);
    engine.transport(next);
  }, [engine, ensureEngine]);

  const handleToggleRecord = useCallback((): void => {
    setRecording((prev) => !prev);
  }, []);

  useEffect(() => {
    let prev = store.getState();
    return store.subscribe((next) => {
      if (storage !== null && persistedChanged(prev, next)) {
        saveState(storage, next);
      }
      if (engineRunningRef.current) syncEngine(engine, prev, next);
      prev = next;
    });
  }, [store, engine, storage]);

  // Engine exposes no active-voice query, so the readout is the held-note
  // count plus notes ringing under sustain, capped at the 12-voice budget
  // once the engine is running. When the engine cannot start (audio-less
  // host) the held count keeps the UI honest.
  const soundingNotes = new Set<number>([...heldNotes, ...sustainedNotes]);
  const voiceCount =
    engineStatus === 'running'
      ? Math.min(soundingNotes.size, MAX_VOICES)
      : soundingNotes.size;

  const lastNoteLabel = lastNote === null ? '--' : noteName(lastNote);
  const bendLabel = formatBend(lastBend);

  const statusText =
    engineStatus === 'running'
      ? 'Audio engine running.'
      : engineStatus === 'starting'
        ? 'Starting audio...'
        : engineStatus === 'error'
          ? `Audio unavailable: ${engineError}. UI works without sound.`
          : 'Audio starts on the first click or key press.';

  return (
    <main className="fm1-app" onPointerDownCapture={() => ensureEngine()}>
      <header className="fm1-app-header">
        <h1 className="fm1-app-title">FM-1</h1>
        <div className="fm1-status-line">
          <span className="fm1-status-item">
            Page{' '}
            <span className="fm1-status-value" data-status="page">
              {state.page}
            </span>
          </span>
          <span className="fm1-status-item">
            Preset{' '}
            <span className="fm1-status-value" data-status="preset">
              {state.edit.name}
            </span>
          </span>
          <span className="fm1-status-item">
            Voices{' '}
            <span className="fm1-status-value" data-status="voices">
              {voiceCount}
            </span>
          </span>
          <span className="fm1-status-item">
            Last note{' '}
            <span className="fm1-status-value" data-status="last-note">
              {lastNoteLabel}
            </span>
          </span>
          <span className="fm1-status-item">
            Bend{' '}
            <span className="fm1-status-value" data-status="bend">
              {bendLabel}
            </span>
          </span>
        </div>
        <p
          className={
            engineStatus === 'error'
              ? 'fm1-engine-status fm1-engine-status--error'
              : 'fm1-engine-status'
          }
          data-engine-status={engineStatus}
          role="status"
        >
          {statusText}
        </p>
      </header>
      <Device
        state={state}
        dispatch={store.dispatch}
        voiceCount={voiceCount}
        lastNote={lastNoteLabel}
        onNoteOn={handleNoteOn}
        onNoteOff={handleNoteOff}
        heldNotes={heldNotes}
        octave={octave}
        onOctaveShift={handleOctaveShift}
        playing={playing}
        recording={recording}
        onTogglePlay={handleTogglePlay}
        onToggleRecord={handleToggleRecord}
      />
      <MidiPanel onMessage={handleMidiMessage} />
      <p className="fm1-hint" data-hint="keyboard">
        Laptop keys: Z-M (lower) and Q-P (upper) rows play; OCT- or OCT+ shift
        the base octave (currently C{octave}).
      </p>
    </main>
  );
}
