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
import { micSupport } from './audio/mic.ts';
import { loadSampleKit } from './audio/sampleBank.ts';
import { DRUM_KITS } from './engine/drums.ts';
import { applyMidiAction } from './midi/apply.ts';
import { parseMidi } from './midi/midi.ts';
import type { MidiMessageHandler } from './midi/midi.ts';
import { MidiPanel } from './midi/MidiPanel.tsx';
import {
  kitPadForStateNote,
  recordingSampleId,
} from './state/kitRouting.ts';
import { loadState, saveState } from './state/persistence.ts';
import type { StorageLike } from './state/persistence.ts';
import { createSampleStore } from './state/samples.ts';
import type { SampleStore } from './state/samples.ts';
import {
  createInitialState,
  createStore,
  kitPatchForState,
} from './state/store.ts';
import type { StoreState } from './state/store.ts';
import { Device } from './ui/Device.tsx';
import { noteName } from './ui/Keys.tsx';
import { wrapBank } from './ui/pages/PresetsPage.tsx';
import { MicPanel } from './ui/MicPanel.tsx';
import type { MicRecordedTake } from './ui/MicPanel.tsx';

const KEYBOARD_OCTAVE_MIN = 0;
const KEYBOARD_OCTAVE_MAX = 8;
const DEFAULT_KEYBOARD_OCTAVE = 4;
/** Decode/playback rate for the 44.1 kHz WAV sample kits and mic takes. */
const SAMPLE_RATE = 44100;

let takeCounter = 0;

function nextTakeIdentity(): { id: string; name: string } {
  takeCounter += 1;
  return {
    id: `t-${Date.now().toString(36)}-${takeCounter}`,
    name: `Take ${takeCounter}`,
  };
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

type EngineStatus = 'idle' | 'starting' | 'running' | 'suspended' | 'error';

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
    prev.effects !== next.effects ||
    prev.kit !== next.kit ||
    prev.recordings !== next.recordings
  );
}

function kitChanged(prev: StoreState, next: StoreState): boolean {
  return (
    prev.kit.on !== next.kit.on ||
    prev.kit.activeKitId !== next.kit.activeKitId ||
    prev.kit.overrides !== next.kit.overrides ||
    prev.recordings !== next.recordings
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
    if (loaded.warnings.length > 0) {
      console.warn(`Load warnings: ${loaded.warnings.join('; ')}`);
    }
    const merged = { ...base, ...loaded.state };
    const bank: 0 | 1 = merged.settings.seq.bank === 0 ? 0 : 1;
    return createStore({
      ...merged,
      transport: { ...merged.transport, bank },
    });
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
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('idle');
  const [contextState, setContextState] = useState<
    AudioContextState | 'none'
  >('none');
  const [engineError, setEngineError] = useState('');
  const [engineVoices, setEngineVoices] = useState<number | null>(null);
  const [sampleStore, setSampleStore] = useState<SampleStore | null>(null);
  const [kitError, setKitError] = useState('');
  const [micSaveError, setMicSaveError] = useState('');
  const [missingRecordings, setMissingRecordings] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [micSupported] = useState<boolean>(() => micSupport());
  const engineRunningRef = useRef(false);
  const engineStartingRef = useRef(false);
  const engineReadyRef = useRef(false);
  const pendingStartNotesRef = useRef<Map<number, number>>(new Map());
  const pendingReleasedNotesRef = useRef<{ note: number; velocity: number }[]>(
    [],
  );
  const sampleStorePromiseRef = useRef<Promise<SampleStore> | null>(null);
  const loadedSamplesRef = useRef<Set<string>>(new Set());
  const kitSyncRevRef = useRef(0);
  const latestRecordingIdRef = useRef<string | null>(null);

  useEffect(() => engine.onVoices(setEngineVoices), [engine]);
  useEffect(() => engine.onContextState(setContextState), [engine]);

  const ensureSampleStore = useCallback((): Promise<SampleStore> => {
    let pending = sampleStorePromiseRef.current;
    if (pending === null) {
      pending = createSampleStore().then((opened) => {
        setSampleStore(opened);
        return opened;
      });
      sampleStorePromiseRef.current = pending;
    }
    return pending;
  }, []);

  useEffect(() => {
    void ensureSampleStore();
  }, [ensureSampleStore]);

  const hasSample = useCallback(
    (sampleId: string): boolean => loadedSamplesRef.current.has(sampleId),
    [],
  );

  const syncKit = useCallback(async (): Promise<void> => {
    const rev = ++kitSyncRevRef.current;
    let pcmStore: SampleStore;
    try {
      pcmStore = await ensureSampleStore();
    } catch (err: unknown) {
      if (rev === kitSyncRevRef.current) setKitError(errorText(err));
      return;
    }
    if (rev !== kitSyncRevRef.current) return;
    const stateNow = store.getState();
    if (!stateNow.kit.on) {
      setKitError('');
      engine.setKit(null);
      return;
    }
    for (const recording of stateNow.recordings) {
      const sampleId = recordingSampleId(recording.id);
      if (loadedSamplesRef.current.has(sampleId)) continue;
      let pcm: Float32Array | null = null;
      try {
        pcm = await pcmStore.load(recording.id);
      } catch {
        pcm = null;
      }
      if (rev !== kitSyncRevRef.current) return;
      if (pcm !== null && pcm.length > 0) {
        engine.uploadSample(sampleId, pcm.slice(), recording.sampleRate);
        loadedSamplesRef.current.add(sampleId);
      }
    }
    const kit =
      DRUM_KITS.find((candidate) => candidate.id === stateNow.kit.activeKitId) ??
      DRUM_KITS[0];
    let kitLoadError: string | null = null;
    if (kit.kind === 'sample') {
      try {
        await loadSampleKit(engine, kit.id, { sampleRate: SAMPLE_RATE });
        if (rev !== kitSyncRevRef.current) return;
        for (const pad of kit.pads) {
          if (pad.kind === 'sample') {
            loadedSamplesRef.current.add(pad.sampleId);
          }
        }
      } catch (err: unknown) {
        kitLoadError = errorText(err);
      }
    }
    if (rev !== kitSyncRevRef.current) return;
    setKitError(kitLoadError ?? '');
    const latest = store.getState();
    const missing = latest.recordings
      .filter(
        (recording) =>
          !loadedSamplesRef.current.has(recordingSampleId(recording.id)),
      )
      .map((recording) => recording.id);
    setMissingRecordings((prev) => {
      if (
        prev.size === missing.length &&
        missing.every((id) => prev.has(id))
      ) {
        return prev;
      }
      return new Set(missing);
    });
    if (!latest.kit.on) {
      engine.setKit(null);
      return;
    }
    engine.setKit(kitPatchForState(latest, hasSample));
  }, [engine, store, ensureSampleStore, hasSample]);

  const playNote = useCallback(
    (note: number, velocity: number): void => {
      const current = store.getState();
      if (current.kit.on) {
        const pad = kitPadForStateNote(current, note, hasSample);
        if (pad !== null && pad.kind === 'sample') {
          engine.playSample(pad.sampleId, velocity, pad.gain);
          return;
        }
      }
      engine.noteOn(note, velocity);
    },
    [engine, store, hasSample],
  );

  const ensureEngine = useCallback((): void => {
    if (engineRunningRef.current || engineStartingRef.current) return;
    engineStartingRef.current = true;
    setEngineStatus('starting');
    void engine
      .start()
      .then(async () => {
        engineStartingRef.current = false;
        engineRunningRef.current = true;
        const current = store.getState();
        engine.setPatch(current.edit);
        engine.setEffects(current.effects);
        engine.setArp(current.settings.arp);
        engine.setSeq(current.settings.seq);
        engine.send({ type: 'setMaster', level: current.settings.masterLevel });
        engine.transport(current.transport.playing);
        // Upload kit samples and send setKit before flushing the queued setup
        // messages so a first tap reaches the worklet after patch and samples.
        try {
          await syncKit();
        } finally {
          engine.flushPending();
        }
        setEngineStatus('running');
        // Replay notes pressed or released during startup after the setup
        // messages and samples have been flushed, so they play the right patch
        // and kit.
        const released = pendingReleasedNotesRef.current;
        pendingReleasedNotesRef.current = [];
        for (const { note, velocity } of released) {
          playNote(note, velocity);
          engine.noteOff(note);
        }
        for (const [note, velocity] of heldRef.current) {
          playNote(note, velocity);
        }
        pendingStartNotesRef.current.clear();
        engineReadyRef.current = true;
      })
      .catch((err: unknown) => {
        engineStartingRef.current = false;
        engineRunningRef.current = false;
        engineReadyRef.current = false;
        pendingStartNotesRef.current.clear();
        pendingReleasedNotesRef.current = [];
        setEngineStatus('error');
        setEngineError(errorText(err));
      });
  }, [engine, playNote, store, syncKit]);

  // pointerdown/touchstart start the engine and resume where the browser
  // treats a held first touch as activation (Safari); Chrome only counts
  // pointerup/touchend/click/keydown, so those remain as well. A context
  // created suspended (or suspended on background) resumes on any of them.
  useEffect(() => {
    const unlock = (): void => {
      ensureEngine();
      void engine.resume().catch(() => undefined);
    };
    const events = [
      'pointerdown',
      'touchstart',
      'pointerup',
      'touchend',
      'click',
      'keydown',
    ] as const;
    for (const type of events) {
      window.addEventListener(type, unlock, { capture: true });
    }
    return () => {
      for (const type of events) {
        window.removeEventListener(type, unlock, { capture: true });
      }
    };
  }, [engine, ensureEngine]);

  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible' && engineRunningRef.current) {
        void engine.resume().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [engine]);

  const handleNoteOn = useCallback(
    (note: number, velocity: number): void => {
      ensureEngine();
      if (store.getState().transport.recording) {
        store.dispatch({ type: 'recordNote', note, velocity });
      }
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
      if (!engineReadyRef.current) {
        // Still starting: hold the note for the post-start replay, or record
        // a quick release to replay after the initial setup is flushed.
        pendingStartNotesRef.current.set(note, velocity);
        return;
      }
      playNote(note, velocity);
    },
    [ensureEngine, playNote, store],
  );

  // A note released while sustain (CC64) is on stays counted until the pedal
  // is released; the engine receives the same note-off and sustain messages.
  const handleNoteOff = useCallback(
    (note: number): void => {
      const pendingVelocity = pendingStartNotesRef.current.get(note);
      pendingStartNotesRef.current.delete(note);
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
      if (pendingVelocity !== undefined) {
        // Released before startup finished: replay the pair after setup and
        // sample loading have been flushed, not before the initial patch.
        pendingReleasedNotesRef.current.push({
          note,
          velocity: pendingVelocity,
        });
        return;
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
    engine.transport(store.getState().transport.playing);
  }, [engine, ensureEngine, store]);

  const handleMicRecorded = useCallback(
    (take: MicRecordedTake): void => {
      const sampleRate = take.sampleRate > 0 ? take.sampleRate : SAMPLE_RATE;
      const frames = take.pcm.length;
      const identity = nextTakeIdentity();
      latestRecordingIdRef.current = identity.id;
      setMicSaveError('');
      store.dispatch({
        type: 'addRecording',
        recording: {
          id: identity.id,
          name: identity.name,
          sampleRate,
          durationMs: Math.round((frames / sampleRate) * 1000),
          frames,
        },
      });
      const sampleId = recordingSampleId(identity.id);
      const uploadNow = (): void => {
        if (loadedSamplesRef.current.has(sampleId)) return;
        if (!engineRunningRef.current) return;
        engine.uploadSample(sampleId, take.pcm.slice(), sampleRate);
        loadedSamplesRef.current.add(sampleId);
        void syncKit();
      };
      uploadNow();
      void ensureSampleStore()
        .then(async (pcmStore) => {
          await pcmStore.save(identity.id, {
            name: identity.name,
            sampleRate,
            pcm: take.pcm,
          });
          uploadNow();
        })
        .catch((err: unknown) => {
          setMicSaveError(errorText(err));
        });
    },
    [engine, ensureSampleStore, store, syncKit],
  );

  const handleMicAssign = useCallback(
    (padIndex: number): void => {
      const recordingId = latestRecordingIdRef.current;
      if (recordingId === null) return;
      const current = store.getState();
      store.dispatch({
        type: 'assignRecording',
        recordingId,
        kitId: current.kit.activeKitId,
        padIndex,
      });
    },
    [store],
  );

  useEffect(() => {
    let prev = store.getState();
    return store.subscribe((next) => {
      if (storage !== null && persistedChanged(prev, next)) {
        saveState(storage, next);
      }
      if (engineRunningRef.current) {
        syncEngine(engine, prev, next);
        // Re-send the kit patch on every kit, override or recording change;
        // sampled kits load their 16 WAVs once through sampleBank.
        if (kitChanged(prev, next)) void syncKit();
      }
      prev = next;
    });
  }, [store, engine, storage, syncKit]);

  // Once the realtime worklet is running, show the engine's own active-voice
  // count from its { type: 'voices', count } reports. Before the engine starts,
  // or when the worklet cannot run on this host, fall back to the held-note
  // count plus notes ringing under sustain.
  const soundingNotes = new Set<number>([...heldNotes, ...sustainedNotes]);
  // Once startup finished, the real AudioContext state decides the status:
  // 'running' only when the context is actually running, 'suspended' when it
  // is started but suspended (e.g. Android after backgrounding).
  const displayStatus: EngineStatus =
    engineStatus === 'idle' ||
    engineStatus === 'starting' ||
    engineStatus === 'error'
      ? engineStatus
      : contextState === 'running'
        ? 'running'
        : 'suspended';
  const voiceCount =
    displayStatus === 'running' && engineVoices !== null
      ? engineVoices
      : soundingNotes.size;

  const lastNoteLabel = lastNote === null ? '--' : noteName(lastNote);
  const bendLabel = formatBend(lastBend);
  const activeKit =
    DRUM_KITS.find((kit) => kit.id === state.kit.activeKitId) ?? DRUM_KITS[0];
  const micStoreLabel =
    !micSupported
      ? 'unsupported'
      : sampleStore === null
        ? 'starting'
        : sampleStore.persistent
          ? 'IndexedDB'
          : 'memory';

  const statusText =
    displayStatus === 'running'
      ? 'Audio engine running.'
      : displayStatus === 'suspended'
        ? 'Tap or press a key to start audio.'
        : displayStatus === 'starting'
          ? 'Starting audio...'
          : displayStatus === 'error'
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
          <span className="fm1-status-item">
            Kit{' '}
            <span className="fm1-status-value" data-status="kit">
              {state.kit.on ? activeKit.label : 'off'}
            </span>
          </span>
          <span className="fm1-status-item">
            Mic{' '}
            <span className="fm1-status-value" data-status="mic">
              {micStoreLabel}
            </span>
          </span>
        </div>
        <p
          className={
            displayStatus === 'error'
              ? 'fm1-engine-status fm1-engine-status--error'
              : 'fm1-engine-status'
          }
          data-engine-status={displayStatus}
          role="status"
        >
          {statusText}
        </p>
        {kitError !== '' && (
          <p
            className="fm1-engine-status fm1-engine-status--error"
            data-kit-error="true"
            role="alert"
          >
            Kit samples unavailable: {kitError}
          </p>
        )}
        {micSaveError !== '' && (
          <p
            className="fm1-engine-status fm1-engine-status--error"
            data-mic-save-error="true"
            role="alert"
          >
            Recording could not be saved: {micSaveError}
          </p>
        )}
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
        onTogglePlay={handleTogglePlay}
        missingRecordings={missingRecordings}
        onSelectSlot={(slot) => store.dispatch({ type: 'selectPreset', slot })}
        onBank={(delta) =>
          store.dispatch({
            type: 'setSelectedSlot',
            slot: wrapBank(state.selectedSlot, delta),
          })
        }
        onSelectKit={(kitId) => store.dispatch({ type: 'selectKit', kitId })}
        onSelectPad={(padIndex) =>
          store.dispatch({ type: 'selectPad', padIndex })
        }
        onToggleKit={() =>
          store.dispatch({ type: 'setKitOn', on: !state.kit.on })
        }
      />
      <MidiPanel onMessage={handleMidiMessage} />
      <MicPanel
        support={micSupported}
        padIndex={state.kit.padIndex}
        persistent={sampleStore === null ? true : sampleStore.persistent}
        onRecorded={handleMicRecorded}
        onAssign={handleMicAssign}
      />
      <p className="fm1-hint" data-hint="keyboard">
        Laptop keys: Z-M (lower) and Q-P (upper) rows play; OCT- or OCT+ shift
        the base octave (currently C{octave}).
      </p>
    </main>
  );
}
