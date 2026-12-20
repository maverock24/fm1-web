// Microphone capture for fm1-web: one short PCM take (2 s by default) from
// the browser microphone, trimmed of leading/trailing silence and normalised
// to a 0.9 peak. The pure helpers (trimPcm, normalisePcm, micSupport,
// micErrorMessage) touch no DOM state, and every navigator/AudioContext read
// happens lazily inside captureSample, so importing this module is side
// effect free and the tests run in Node without a device.
//
// Capture path: AudioContext + createMediaStreamSource + a ScriptProcessorNode.
// ScriptProcessorNode is deprecated but chosen over AudioWorklet on purpose:
// it needs no module file, no async addModule and no MessagePort protocol, its
// main-thread callback is trivially stubbed in tests, and a take of at most
// 2 s is not latency sensitive. The processor is connected to destination only
// because browsers do not fire onaudioprocess otherwise; its output is unused.

/** Default take length in seconds. */
export const DEFAULT_MAX_SECONDS = 2;
/** Peak level every captured take is normalised to. */
export const DEFAULT_PEAK = 0.9;
/** Silence threshold in dB below the take peak used when trimming. */
export const DEFAULT_THRESHOLD_DB = -40;
/** ScriptProcessorNode block size (power of two, 256..16384). */
const BLOCK_SIZE = 4096;

/** Structural slice of MediaStreamTrack. */
export interface MicTrackLike {
  stop(): void;
}

/** Structural slice of MediaStream. */
export interface MicStreamLike {
  getTracks(): MicTrackLike[];
}

/** Structural slice of navigator.mediaDevices used here. */
export interface MediaDevicesLike {
  getUserMedia?(constraints: { audio: boolean }): Promise<MicStreamLike>;
}

/** Structural slice of navigator used here. */
export interface MicNavigatorLike {
  readonly mediaDevices?: MediaDevicesLike | undefined;
}

/** Structural slice of AudioNode. */
export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect(): void;
}

/** Structural slice of the ScriptProcessorNode event. */
export interface AudioProcessEventLike {
  readonly inputBuffer: { getChannelData(channel: number): Float32Array };
}

/** Structural slice of ScriptProcessorNode. */
export interface ScriptProcessorLike extends AudioNodeLike {
  onaudioprocess: ((event: AudioProcessEventLike) => void) | null;
}

/** Structural slice of AudioContext used here. */
export interface AudioContextLike {
  readonly sampleRate: number;
  readonly destination: AudioNodeLike;
  createMediaStreamSource(stream: MicStreamLike): AudioNodeLike;
  createScriptProcessor(
    bufferSize: number,
    inputs: number,
    outputs: number,
  ): ScriptProcessorLike;
  resume?(): Promise<void>;
  close(): Promise<void>;
}

/** Constructor shape of AudioContext. */
export type AudioContextCtorLike = new () => AudioContextLike;

/** Options for captureSample. */
export interface CaptureOptions {
  readonly maxSeconds?: number;
  readonly nav?: MicNavigatorLike;
  readonly AudioCtx?: AudioContextCtorLike;
}

/** One captured take, already trimmed and normalised. */
export interface CaptureResult {
  readonly pcm: Float32Array;
  readonly sampleRate: number;
}

/** Handle returned by captureSample. */
export interface CaptureHandle {
  /** Resolves once capture has stopped and the take is processed. */
  readonly result: Promise<CaptureResult>;
  /** Ends the take early without waiting for maxSeconds. */
  stop(): void;
}

function defaultNavigator(): MicNavigatorLike | undefined {
  const g = globalThis as unknown as { navigator?: MicNavigatorLike };
  return g.navigator;
}

function defaultAudioContextCtor(): AudioContextCtorLike | undefined {
  const g = globalThis as unknown as {
    AudioContext?: AudioContextCtorLike;
    webkitAudioContext?: AudioContextCtorLike;
  };
  return g.AudioContext ?? g.webkitAudioContext;
}

/** True when the browser exposes navigator.mediaDevices.getUserMedia. */
export function micSupport(
  nav: MicNavigatorLike | undefined = defaultNavigator(),
): boolean {
  return typeof nav?.mediaDevices?.getUserMedia === 'function';
}

/** Plain-English message for a getUserMedia / capture failure. */
export function micErrorMessage(err: unknown): string {
  const name =
    err !== null && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Microphone permission was denied. Allow microphone access and try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone was found on this device.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The microphone is busy or could not be read.';
    case 'SecurityError':
      return 'Microphone access needs a secure (https) page.';
    case '':
      return 'Microphone capture failed.';
    default:
      if (name === 'Error' && err instanceof Error && err.message !== '') {
        return err.message;
      }
      return `Microphone capture failed (${name}).`;
  }
}

/**
 * Strip leading and trailing silence from a PCM buffer. A frame counts as
 * silence when its absolute level is below thresholdDb relative to the buffer
 * peak. Returns an empty array for an all-silent or empty buffer.
 */
export function trimPcm(
  pcm: Float32Array,
  sampleRate: number,
  thresholdDb: number = DEFAULT_THRESHOLD_DB,
): Float32Array {
  if (pcm.length === 0 || sampleRate <= 0) return new Float32Array(0);
  let peak = 0;
  for (let i = 0; i < pcm.length; i += 1) {
    const level = Math.abs(pcm[i]);
    if (level > peak) peak = level;
  }
  if (peak === 0) return new Float32Array(0);
  const threshold = peak * Math.pow(10, thresholdDb / 20);
  let start = 0;
  while (start < pcm.length && Math.abs(pcm[start]) < threshold) start += 1;
  if (start === pcm.length) return new Float32Array(0);
  let end = pcm.length - 1;
  while (end > start && Math.abs(pcm[end]) < threshold) end -= 1;
  return pcm.slice(start, end + 1);
}

/**
 * Scale a PCM buffer so its peak absolute value equals peakTarget. A silent
 * buffer stays silent zeros (never NaN); the input is not modified.
 */
export function normalisePcm(
  pcm: Float32Array,
  peakTarget: number = DEFAULT_PEAK,
): Float32Array {
  const out = new Float32Array(pcm.length);
  let peak = 0;
  for (let i = 0; i < pcm.length; i += 1) {
    const level = Math.abs(pcm[i]);
    if (level > peak) peak = level;
  }
  if (peak === 0) return out;
  const gain = peakTarget / peak;
  for (let i = 0; i < pcm.length; i += 1) out[i] = pcm[i] * gain;
  return out;
}

function concatChunks(chunks: Float32Array[], total: number): Float32Array {
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function stopTracks(stream: MicStreamLike | null): void {
  if (stream === null) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // A track that refuses to stop is already unusable; keep releasing.
    }
  }
}

/**
 * Capture one take from the microphone. Call it from a user gesture; nothing
 * is requested at import time. The take ends when the returned handle's stop()
 * is called or after maxSeconds, whichever comes first. Stream tracks are
 * always stopped and the AudioContext is always closed, on success and failure.
 */
export function captureSample(
  opts: CaptureOptions = {},
): CaptureHandle {
  const maxSeconds = opts.maxSeconds ?? DEFAULT_MAX_SECONDS;
  const maxMs = Math.max(1, Math.round(maxSeconds * 1000));
  const nav = opts.nav ?? defaultNavigator();
  const AudioCtor = opts.AudioCtx ?? defaultAudioContextCtor();

  let pendingStop = false;
  let finishCapture: (() => void) | null = null;

  const result = new Promise<CaptureResult>((resolve, reject) => {
    const run = async (): Promise<void> => {
      const devices = nav?.mediaDevices;
      const getUserMedia = devices?.getUserMedia?.bind(devices);
      if (!micSupport(nav) || AudioCtor === undefined || getUserMedia === undefined) {
        reject(
          new Error('Microphone capture is not supported in this browser.'),
        );
        return;
      }

      let stream: MicStreamLike;
      try {
        stream = await getUserMedia({ audio: true });
      } catch (err) {
        reject(new Error(micErrorMessage(err)));
        return;
      }

      let ctx: AudioContextLike | null = null;
      let source: AudioNodeLike | null = null;
      let processor: ScriptProcessorLike | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let done = false;

      const release = (): void => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        if (processor !== null) {
          processor.onaudioprocess = null;
          try {
            processor.disconnect();
          } catch {
            // Already disconnected.
          }
          processor = null;
        }
        if (source !== null) {
          try {
            source.disconnect();
          } catch {
            // Already disconnected.
          }
          source = null;
        }
        stopTracks(stream);
        if (ctx !== null) {
          const closing = ctx;
          ctx = null;
          try {
            const closed = closing.close();
            void closed.catch(() => undefined);
          } catch {
            // Closing an already closed context is harmless.
          }
        }
      };

      try {
        const audio = new AudioCtor();
        ctx = audio;
        const rate =
          Number.isFinite(audio.sampleRate) && audio.sampleRate > 0
            ? audio.sampleRate
            : 44100;
        source = audio.createMediaStreamSource(stream);
        const node = audio.createScriptProcessor(BLOCK_SIZE, 1, 1);
        processor = node;
        const chunks: Float32Array[] = [];
        let total = 0;
        node.onaudioprocess = (event: AudioProcessEventLike) => {
          if (done) return;
          const input = event.inputBuffer.getChannelData(0);
          if (input.length === 0) return;
          // Copy: the browser reuses the input buffer for every callback.
          chunks.push(input.slice());
          total += input.length;
        };
        source.connect(node);
        node.connect(audio.destination);
        if (typeof audio.resume === 'function') {
          const resuming = audio.resume();
          void resuming.catch(() => undefined);
        }

        const finish = (): void => {
          if (done) return;
          done = true;
          const pcm = concatChunks(chunks, total);
          release();
          resolve({
            pcm: normalisePcm(trimPcm(pcm, rate)),
            sampleRate: rate,
          });
        };

        finishCapture = finish;
        timer = setTimeout(finish, maxMs);
        if (pendingStop) finish();
      } catch (err) {
        release();
        reject(new Error(micErrorMessage(err)));
      }
    };

    void run();
  });

  return {
    result,
    stop: () => {
      if (finishCapture === null) {
        pendingStop = true;
        return;
      }
      finishCapture();
    },
  };
}
