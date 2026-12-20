// Sample kit loader for fm1-web: fetches every sample pad of a sampled drum
// kit from /samples/<kit>/pNN.wav, decodes the WAV bytes, downmixes to mono
// and uploads the PCM to the engine. The worklet sampleLoad transfer detaches
// the uploaded Float32Array, so each upload gets its own copy.

import { getKit } from '../engine/drums.ts';
import type { Engine } from './engine.ts';

/** Decoded audio in the shape the loader needs. */
export interface DecodedAudio {
  readonly channelData: readonly Float32Array[];
  readonly sampleRate: number;
}

export type DecodeSamples = (
  bytes: ArrayBuffer,
  sampleRate: number,
) => Promise<DecodedAudio>;

export interface FetchResponseLike {
  readonly ok: boolean;
  readonly status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type FetchLike = (url: string) => Promise<FetchResponseLike>;

export interface LoadSampleKitOptions {
  readonly sampleRate: number;
  readonly fetchImpl?: FetchLike;
  readonly decode?: DecodeSamples;
}

export interface SampleKitLoad {
  readonly pads: number;
  readonly frames: number;
  readonly bytes: number;
}

export type SampleUploader = Pick<Engine, 'uploadSample'>;

const cache = new Map<string, Promise<SampleKitLoad>>();
const loaded = new Set<string>();

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message: unknown }).message === 'string'
  ) {
    return (err as { message: string }).message;
  }
  return err === undefined || err === null ? 'unknown error' : String(err);
}

function defaultFetch(): FetchLike {
  return (url) => fetch(url);
}

function defaultDecode(
  bytes: ArrayBuffer,
  sampleRate: number,
): Promise<DecodedAudio> {
  const context = new OfflineAudioContext(1, 1, sampleRate);
  return context.decodeAudioData(bytes).then((buffer) => {
    const channelData: Float32Array[] = [];
    for (let i = 0; i < buffer.numberOfChannels; i++) {
      channelData.push(buffer.getChannelData(i));
    }
    return { channelData, sampleRate: buffer.sampleRate };
  });
}

/** Average all decoded channels into one mono signal. */
function downmix(channels: readonly Float32Array[]): Float32Array {
  if (channels.length === 0) {
    throw new Error('decoded audio has no channels');
  }
  if (channels.length === 1) return channels[0];
  let frames = channels[0].length;
  for (let c = 1; c < channels.length; c++) {
    frames = Math.min(frames, channels[c].length);
  }
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (const channel of channels) sum += channel[i];
    mono[i] = sum / channels.length;
  }
  return mono;
}

async function fetchSample(
  fetchImpl: FetchLike,
  url: string,
): Promise<ArrayBuffer> {
  const response = await fetchImpl(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.arrayBuffer();
}

async function loadKit(
  engine: SampleUploader,
  kitId: string,
  opts: LoadSampleKitOptions,
): Promise<SampleKitLoad> {
  const kit = getKit(kitId);
  const fetchImpl = opts.fetchImpl ?? defaultFetch();
  const decode = opts.decode ?? defaultDecode;
  let pads = 0;
  let frames = 0;
  let bytes = 0;
  for (const pad of kit.pads) {
    if (pad.kind !== 'sample') continue;
    try {
      const raw = await fetchSample(fetchImpl, pad.sampleId);
      bytes += raw.byteLength;
      const decoded = await decode(raw, opts.sampleRate);
      const pcm = downmix(decoded.channelData);
      // uploadSample transfers pcm.buffer, which detaches the sender's view;
      // pass a copy so the decoded channel data stays usable.
      engine.uploadSample(pad.sampleId, pcm.slice(), opts.sampleRate);
      pads += 1;
      frames += pcm.length;
    } catch (err) {
      throw new Error(`sample ${pad.sampleId} failed: ${describeError(err)}`);
    }
  }
  return { pads, frames, bytes };
}

/**
 * Fetch, decode and upload every sample pad of a sampled kit. Duplicate and
 * parallel calls for the same kit share one in-flight load; a failure clears
 * the cache entry so a retry uploads again.
 */
export function loadSampleKit(
  engine: SampleUploader,
  kitId: string,
  opts: LoadSampleKitOptions,
): Promise<SampleKitLoad> {
  const cached = cache.get(kitId);
  if (cached !== undefined) return cached;
  const pending = loadKit(engine, kitId, opts);
  cache.set(kitId, pending);
  pending.then(
    () => {
      loaded.add(kitId);
    },
    () => {
      if (cache.get(kitId) === pending) cache.delete(kitId);
    },
  );
  return pending;
}

/** True once a kit load has completed since the last cache reset. */
export function isKitLoaded(kitId: string): boolean {
  return loaded.has(kitId);
}

/** Drop every cached kit load result. */
export function resetSampleBankCache(): void {
  cache.clear();
  loaded.clear();
}
