// Main-thread engine for fm1-web: a lazy realtime AudioContext with one
// AudioWorkletNode, send helpers, and an OfflineAudioContext render path.
// The realtime context is built only inside start(), called from a gesture.

import workletUrl from '../engine/worklet.ts?worker&url';
import { isAckMessage, isVoicesMessage } from '../engine/protocol.ts';
import type { WorkletMessage } from '../engine/protocol.ts';
import type {
  ArpPatch,
  EffectsPatch,
  EngineEvent,
  KitPatch,
  Patch,
  SeqPatch,
} from '../engine/types.ts';

const PROCESSOR_NAME = 'fm1-processor';
const SYNC_ID = 1;
/** Generous cap for the worklet handshake; a real ack arrives in milliseconds. */
const SYNC_TIMEOUT_MS = 10000;
/** Cap for messages queued before the worklet node exists. */
const MAX_QUEUED_MESSAGES = 512;

export interface OfflineRender {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

export interface Engine {
  start(): Promise<void>;
  send(message: WorkletMessage): void;
  /** Flush messages queued before this call, in send order, and stop queuing. */
  flushPending(): void;
  /** Subscribe to the engine's active-voice count; returns an unsubscribe. */
  onVoices(listener: (count: number) => void): () => void;
  /** Current AudioContext state, or 'none' before the context exists. */
  getContextState(): AudioContextState | 'none';
  /** Subscribe to AudioContext state changes; fires immediately on subscribe. */
  onContextState(
    listener: (state: AudioContextState | 'none') => void,
  ): () => void;
  noteOn(note: number, velocity: number): void;
  noteOff(note: number): void;
  setPatch(patch: Patch): void;
  setEffects(effects: EffectsPatch): void;
  setArp(arp: ArpPatch): void;
  setSeq(seq: SeqPatch): void;
  setKit(kit: KitPatch | null): void;
  /** Upload PCM to the worklet; transfers `pcm.buffer`, detaching the sender. */
  uploadSample(id: string, pcm: Float32Array, sampleRate: number): void;
  playSample(id: string, velocity: number, gain?: number): void;
  transport(running: boolean): void;
  pitchBend(semitones: number): void;
  modWheel(value: number): void;
  suspend(): Promise<void>;
  resume(): Promise<void>;
  renderOffline(
    patch: Patch,
    events: readonly EngineEvent[],
    seconds: number,
    sampleRate: number,
  ): Promise<OfflineRender>;
}

function postToNode(
  target: AudioWorkletNode,
  message: WorkletMessage,
  transfer?: Transferable[],
): void {
  if (transfer !== undefined && transfer.length > 0) {
    target.port.postMessage(message, transfer);
  } else {
    target.port.postMessage(message);
  }
}

function contextStateOf(context: AudioContext): AudioContextState {
  // Stubbed contexts in tests may omit `state`; real AudioContexts always
  // expose it, so an absent value means the context is usable.
  const state = context.state as AudioContextState | undefined;
  return state ?? 'running';
}

function nodeOptions(): AudioWorkletNodeOptions {
  return {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  };
}

function waitForAck(
  node: AudioWorkletNode,
  id: number,
  timeoutMs: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      node.port.onmessage = null;
      reject(new Error(`worklet sync ack timed out after ${timeoutMs} ms`));
    }, timeoutMs);
    node.port.onmessage = (event: MessageEvent) => {
      const data: unknown = event.data;
      if (isAckMessage(data) && data.id === id) {
        clearTimeout(timer);
        node.port.onmessage = null;
        resolve();
      }
    };
  });
}

function toWorkletMessage(event: EngineEvent): WorkletMessage {
  switch (event.type) {
    case 'setPatch':
      return { type: 'patch', patch: event.patch, frame: event.frame };
    case 'setEffects':
      return { type: 'fx', effects: event.effects, frame: event.frame };
    case 'setKit':
      return { type: 'kit', kit: event.kit, frame: event.frame };
    default:
      return event;
  }
}

export async function renderOffline(
  patch: Patch,
  events: readonly EngineEvent[],
  seconds: number,
  sampleRate: number,
): Promise<OfflineRender> {
  const rate =
    Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
  const frames = Math.max(1, Math.ceil(seconds * rate));
  const ctx = new OfflineAudioContext(2, frames, rate);
  await ctx.audioWorklet.addModule(workletUrl);
  const node = new AudioWorkletNode(ctx, PROCESSOR_NAME, nodeOptions());
  node.connect(ctx.destination);
  // Port messages are dispatched on the audio worklet thread. Chromium can
  // render a short OfflineAudioContext to completion before that thread has
  // processed messages posted just before startRendering, which yields a
  // silent buffer. Suspend at frame 0, post the patch, events and a sync
  // request, wait for the worklet's ack (proving the earlier messages are in
  // its queue), then resume.
  const ack = waitForAck(node, SYNC_ID, SYNC_TIMEOUT_MS);
  const initial: WorkletMessage = { type: 'patch', patch, frame: 0 };
  node.port.postMessage(initial);
  // Events are posted before the sync request so the ack proves the sample
  // loads, kit changes and plays are queued ahead of the first render block.
  // A `sampleLoad` transfers `pcm.buffer`, which detaches the sender's view;
  // callers that keep using the PCM must pass a copy.
  for (const event of events) {
    node.port.postMessage(
      toWorkletMessage(event),
      event.type === 'sampleLoad' ? [event.pcm.buffer as ArrayBuffer] : [],
    );
  }
  node.port.postMessage({ type: 'sync', id: SYNC_ID });
  const suspended = ctx.suspend(0);
  const rendering = ctx.startRendering();
  await suspended;
  try {
    await ack;
  } catch (err) {
    void ctx.resume();
    throw err;
  }
  await ctx.resume();
  const buffer = await rendering;
  return {
    left: buffer.getChannelData(0),
    right: buffer.getChannelData(1),
    sampleRate: buffer.sampleRate,
  };
}

export function createEngine(): Engine {
  let ctx: AudioContext | null = null;
  let node: AudioWorkletNode | null = null;
  let started: Promise<void> | null = null;
  let loadedModuleUrl: string | null = null;
  let contextState: AudioContextState | 'none' = 'none';
  let flushed = false;
  let stateListener: (() => void) | null = null;
  const voiceListeners = new Set<(count: number) => void>();
  const contextStateListeners = new Set<
    (state: AudioContextState | 'none') => void
  >();
  const queued: { message: WorkletMessage; transfer?: Transferable[] }[] = [];

  const setContextState = (next: AudioContextState | 'none'): void => {
    if (contextState === next) return;
    contextState = next;
    for (const listener of contextStateListeners) listener(next);
  };

  const send = (message: WorkletMessage, transfer?: Transferable[]): void => {
    if (node === null || !flushed) {
      if (queued.length >= MAX_QUEUED_MESSAGES) queued.shift();
      queued.push({ message, transfer });
      return;
    }
    postToNode(node, message, transfer);
  };

  const flushPending = (): void => {
    if (node === null || flushed) return;
    flushed = true;
    for (const item of queued) {
      postToNode(node, item.message, item.transfer);
    }
    queued.length = 0;
  };

  const onVoices = (listener: (count: number) => void): (() => void) => {
    voiceListeners.add(listener);
    return () => {
      voiceListeners.delete(listener);
    };
  };

  const onContextState = (
    listener: (state: AudioContextState | 'none') => void,
  ): (() => void) => {
    contextStateListeners.add(listener);
    listener(contextState);
    return () => {
      contextStateListeners.delete(listener);
    };
  };

  const start = (): Promise<void> => {
    if (started !== null) return started;
    started = (async () => {
      const audioContext = new AudioContext();
      ctx = audioContext;
      const onStateChange = (): void => {
        // Ignore late events from a context that has already been discarded.
        if (ctx !== audioContext) return;
        setContextState(contextStateOf(audioContext));
      };
      stateListener = onStateChange;
      if (typeof audioContext.addEventListener === 'function') {
        audioContext.addEventListener('statechange', onStateChange);
      }
      setContextState(contextStateOf(audioContext));
      // Chrome creates the context suspended when the gesture that started it
      // was a non-activation event (touch pointerdown). Kick resume() without
      // awaiting it: Chrome keeps the promise pending until a later user
      // activation, which would otherwise stall start().
      if (contextStateOf(audioContext) !== 'running') {
        try {
          void audioContext.resume().catch(() => undefined);
        } catch {
          // Resume can fail until a real activation arrives; ignore here.
        }
      }
      if (loadedModuleUrl !== workletUrl) {
        await audioContext.audioWorklet.addModule(workletUrl);
        loadedModuleUrl = workletUrl;
      }
      const workletNode = new AudioWorkletNode(
        audioContext,
        PROCESSOR_NAME,
        nodeOptions(),
      );
      workletNode.port.onmessage = (event: MessageEvent) => {
        const data: unknown = event.data;
        if (!isVoicesMessage(data)) return;
        for (const listener of voiceListeners) listener(data.count);
      };
      workletNode.connect(audioContext.destination);
      node = workletNode;
      // Setup messages (patch, effects, kit, samples) are queued after this
      // and flushed by the caller via flushPending() so an early tap does not
      // reach the worklet before its patch and samples are loaded.
    })();
    started.catch(() => {
      const failedContext = ctx;
      const failedListener = stateListener;
      started = null;
      ctx = null;
      node = null;
      flushed = false;
      stateListener = null;
      loadedModuleUrl = null;
      queued.length = 0;
      if (
        failedContext !== null &&
        failedListener !== null &&
        typeof failedContext.removeEventListener === 'function'
      ) {
        failedContext.removeEventListener('statechange', failedListener);
      }
      if (failedContext !== null && typeof failedContext.close === 'function') {
        try {
          void failedContext.close().catch(() => undefined);
        } catch {
          // Close can fail if the context never finished starting; ignore.
        }
      }
      setContextState('none');
    });
    return started;
  };

  const suspend = async (): Promise<void> => {
    if (ctx !== null) await ctx.suspend();
  };

  const resume = async (): Promise<void> => {
    if (ctx !== null) await ctx.resume();
  };

  return {
    start,
    send,
    flushPending,
    onVoices,
    getContextState: () => contextState,
    onContextState,
    noteOn: (note, velocity) => send({ type: 'noteOn', note, velocity }),
    noteOff: (note) => send({ type: 'noteOff', note }),
    setPatch: (patch) => send({ type: 'patch', patch }),
    setEffects: (effects) => send({ type: 'fx', effects }),
    setArp: (arp) => send({ type: 'arp', arp }),
    setSeq: (seq) => send({ type: 'seq', seq }),
    setKit: (kit) => send({ type: 'kit', kit }),
    uploadSample: (id, pcm, sampleRate) =>
      send({ type: 'sampleLoad', id, pcm, sampleRate }, [
        pcm.buffer as ArrayBuffer,
      ]),
    playSample: (id, velocity, gain) =>
      send({ type: 'samplePlay', id, velocity, gain }),
    transport: (running) => send({ type: 'transport', running }),
    pitchBend: (semitones) => send({ type: 'pitchBend', semitones }),
    modWheel: (value) => send({ type: 'modWheel', value }),
    suspend,
    resume,
    renderOffline,
  };
}
