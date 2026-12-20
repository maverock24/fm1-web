import { beforeEach, describe, expect, it } from 'vitest';
import {
  isKitLoaded,
  loadSampleKit,
  resetSampleBankCache,
} from './sampleBank.ts';
import type { DecodeSamples, FetchLike } from './sampleBank.ts';

const SAMPLE_RATE = 44100;

interface Upload {
  readonly id: string;
  readonly pcm: Float32Array;
  readonly sampleRate: number;
}

function makeUploader(uploads: Upload[]) {
  return {
    uploadSample(id: string, pcm: Float32Array, sampleRate: number): void {
      uploads.push({ id, pcm, sampleRate });
    },
  };
}

function makeFetch(decodeFrame: (url: string) => ArrayBuffer): {
  fetchImpl: FetchLike;
  calls: string[];
} {
  const calls: string[] = [];
  const fetchImpl: FetchLike = async (url) => {
    calls.push(url);
    const bytes = decodeFrame(url);
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes,
    };
  };
  return { fetchImpl, calls };
}

function monoDecode(): DecodeSamples {
  return async (bytes) => ({
    channelData: [new Float32Array(bytes.byteLength).map((_, i) => i % 7)],
    sampleRate: SAMPLE_RATE,
  });
}

describe('sampleBank', () => {
  beforeEach(() => {
    resetSampleBankCache();
  });

  it('uploads all 16 pads with mono lengths and sums frames and bytes', async () => {
    const uploads: Upload[] = [];
    const engine = makeUploader(uploads);
    const raw = new Uint8Array(100).fill(9).buffer;
    let call = 0;
    const { fetchImpl, calls } = makeFetch(() => raw);
    const decode: DecodeSamples = async (_bytes) => {
      const length = 10 + call++;
      return {
        channelData: [new Float32Array(length).map((_, i) => length + i)],
        sampleRate: SAMPLE_RATE,
      };
    };

    const result = await loadSampleKit(engine, 'beat', {
      sampleRate: SAMPLE_RATE,
      fetchImpl,
      decode,
    });

    expect(result.pads).toBe(16);
    expect(result.frames).toBe(16 * 10 + (15 * 16) / 2);
    expect(result.bytes).toBe(16 * 100);
    expect(calls).toEqual(
      Array.from({ length: 16 }, (_, i) => `/samples/beat/p${String(i).padStart(2, '0')}.wav`),
    );
    expect(uploads.map((u) => u.id)).toEqual(calls);
    expect(uploads.every((u) => u.sampleRate === SAMPLE_RATE)).toBe(true);
    expect(uploads.map((u) => u.pcm.length)).toEqual(
      Array.from({ length: 16 }, (_, i) => 10 + i),
    );
  });

  it('does not fetch or upload again on a second call', async () => {
    const uploads: Upload[] = [];
    const engine = makeUploader(uploads);
    const raw = new ArrayBuffer(8);
    const { fetchImpl, calls } = makeFetch(() => raw);
    const decode: DecodeSamples = async () => ({
      channelData: [new Float32Array(4)],
      sampleRate: SAMPLE_RATE,
    });

    const first = await loadSampleKit(engine, 'world', {
      sampleRate: SAMPLE_RATE,
      fetchImpl,
      decode,
    });
    const second = await loadSampleKit(engine, 'world', {
      sampleRate: SAMPLE_RATE,
      fetchImpl,
      decode,
    });

    expect(second).toEqual(first);
    expect(calls).toHaveLength(16);
    expect(uploads).toHaveLength(16);
    expect(isKitLoaded('world')).toBe(true);
    expect(isKitLoaded('beat')).toBe(false);
  });

  it('shares one in-flight load for parallel calls', async () => {
    const uploads: Upload[] = [];
    const engine = makeUploader(uploads);
    const raw = new ArrayBuffer(4);
    const { fetchImpl, calls } = makeFetch(() => raw);
    const decode: DecodeSamples = async () => ({
      channelData: [new Float32Array(2)],
      sampleRate: SAMPLE_RATE,
    });

    const [a, b] = await Promise.all([
      loadSampleKit(engine, 'acoustic', {
        sampleRate: SAMPLE_RATE,
        fetchImpl,
        decode,
      }),
      loadSampleKit(engine, 'acoustic', {
        sampleRate: SAMPLE_RATE,
        fetchImpl,
        decode,
      }),
    ]);

    expect(a).toEqual(b);
    expect(calls).toHaveLength(16);
    expect(uploads).toHaveLength(16);
  });

  it('downmixes stereo channels to their average', async () => {
    const uploads: Upload[] = [];
    const engine = makeUploader(uploads);
    const raw = new ArrayBuffer(4);
    const { fetchImpl } = makeFetch(() => raw);
    const decode: DecodeSamples = async () => ({
      channelData: [
        new Float32Array([0.25, -0.5, 1]),
        new Float32Array([0.75, 0.5, -1]),
      ],
      sampleRate: SAMPLE_RATE,
    });

    await loadSampleKit(engine, 'beat', {
      sampleRate: SAMPLE_RATE,
      fetchImpl,
      decode,
    });

    const pcm = uploads[0].pcm;
    expect(Array.from(pcm)).toEqual([0.5, 0, 0]);
  });

  it('uploads a copy so the decoded channel stays intact', async () => {
    const uploads: Upload[] = [];
    const engine = makeUploader(uploads);
    const raw = new ArrayBuffer(4);
    const { fetchImpl } = makeFetch(() => raw);
    const channel = new Float32Array([0.125, 0.25, 0.375]);
    const decode: DecodeSamples = async () => ({
      channelData: [channel],
      sampleRate: SAMPLE_RATE,
    });

    await loadSampleKit(engine, 'beat', {
      sampleRate: SAMPLE_RATE,
      fetchImpl,
      decode,
    });

    expect(uploads[0].pcm).not.toBe(channel);
    expect(Array.from(uploads[0].pcm)).toEqual([0.125, 0.25, 0.375]);
    expect(Array.from(channel)).toEqual([0.125, 0.25, 0.375]);
  });

  it('rejects naming the failed pad and lets a retry upload again', async () => {
    const uploads: Upload[] = [];
    const engine = makeUploader(uploads);
    const raw = new ArrayBuffer(4);
    let failPad3 = true;
    const fetchImpl: FetchLike = async (url) => {
      if (failPad3 && url.endsWith('/p03.wav')) {
        throw new Error('network down');
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => raw,
      };
    };
    const decode: DecodeSamples = async () => ({
      channelData: [new Float32Array(2)],
      sampleRate: SAMPLE_RATE,
    });

    await expect(
      loadSampleKit(engine, 'beat', {
        sampleRate: SAMPLE_RATE,
        fetchImpl,
        decode,
      }),
    ).rejects.toThrow('sample /samples/beat/p03.wav failed: network down');
    expect(isKitLoaded('beat')).toBe(false);
    expect(uploads).toHaveLength(3);

    failPad3 = false;
    const result = await loadSampleKit(engine, 'beat', {
      sampleRate: SAMPLE_RATE,
      fetchImpl,
      decode,
    });
    expect(result.pads).toBe(16);
    expect(isKitLoaded('beat')).toBe(true);
  });

  it('rejects on a non-ok HTTP response', async () => {
    const uploads: Upload[] = [];
    const engine = makeUploader(uploads);
    const fetchImpl: FetchLike = async () => ({
      ok: false,
      status: 404,
      arrayBuffer: async () => new ArrayBuffer(0),
    });

    await expect(
      loadSampleKit(engine, 'beat', {
        sampleRate: SAMPLE_RATE,
        fetchImpl,
        decode: monoDecode(),
      }),
    ).rejects.toThrow('sample /samples/beat/p00.wav failed: HTTP 404');
  });

  it('resetSampleBankCache clears loaded state', async () => {
    const uploads: Upload[] = [];
    const engine = makeUploader(uploads);
    const { fetchImpl } = makeFetch(() => new ArrayBuffer(4));
    const decode = monoDecode();

    await loadSampleKit(engine, 'beat', {
      sampleRate: SAMPLE_RATE,
      fetchImpl,
      decode,
    });
    expect(isKitLoaded('beat')).toBe(true);

    resetSampleBankCache();
    expect(isKitLoaded('beat')).toBe(false);

    await loadSampleKit(engine, 'beat', {
      sampleRate: SAMPLE_RATE,
      fetchImpl,
      decode,
    });
    expect(uploads).toHaveLength(32);
  });

  it('rejects an unknown kit id', async () => {
    const uploads: Upload[] = [];
    await expect(
      loadSampleKit(makeUploader(uploads), 'nope', {
        sampleRate: SAMPLE_RATE,
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          arrayBuffer: async () => new ArrayBuffer(0),
        }),
        decode: monoDecode(),
      }),
    ).rejects.toThrow('unknown drum kit: nope');
  });
});
