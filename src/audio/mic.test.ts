import { describe, expect, it } from 'vitest';
import type {
  AudioContextLike,
  AudioNodeLike,
  AudioProcessEventLike,
  MicNavigatorLike,
  MicStreamLike,
  MicTrackLike,
  ScriptProcessorLike,
} from './mic.ts';
import {
  captureSample,
  micErrorMessage,
  micSupport,
  normalisePcm,
  trimPcm,
} from './mic.ts';

function peakOf(pcm: Float32Array): number {
  let peak = 0;
  for (const value of pcm) {
    const level = Math.abs(value);
    if (level > peak) peak = level;
  }
  return peak;
}

class FakeNode implements AudioNodeLike {
  connect(_destination: AudioNodeLike): unknown {
    return undefined;
  }
  disconnect(): void {
    // Nothing to release in a fake node.
  }
}

class FakeProcessor extends FakeNode implements ScriptProcessorLike {
  onaudioprocess: ((event: AudioProcessEventLike) => void) | null = null;
  emit(input: Float32Array): void {
    this.onaudioprocess?.({
      inputBuffer: { getChannelData: () => input },
    });
  }
}

interface FakeAudio {
  AudioCtx: new () => AudioContextLike;
  processor(): FakeProcessor;
  closed(): boolean;
}

function makeAudioCtor(options: { failSource?: boolean } = {}): FakeAudio {
  let processor: FakeProcessor | null = null;
  let closed = false;
  class StubAudioContext implements AudioContextLike {
    readonly sampleRate = 44100;
    readonly destination: AudioNodeLike = new FakeNode();
    createMediaStreamSource(_stream: MicStreamLike): AudioNodeLike {
      if (options.failSource === true) {
        throw new Error('source unavailable');
      }
      return new FakeNode();
    }
    createScriptProcessor(): ScriptProcessorLike {
      processor = new FakeProcessor();
      return processor;
    }
    resume(): Promise<void> {
      return Promise.resolve();
    }
    close(): Promise<void> {
      closed = true;
      return Promise.resolve();
    }
  }
  return {
    AudioCtx: StubAudioContext,
    processor(): FakeProcessor {
      if (processor === null) throw new Error('no processor was created');
      return processor;
    },
    closed: () => closed,
  };
}

interface FakeStream {
  stream: MicStreamLike;
  track: MicTrackLike & { stops: number };
}

function makeStream(): FakeStream {
  const track = {
    stops: 0,
    stop(): void {
      track.stops += 1;
    },
  };
  return { stream: { getTracks: () => [track] }, track };
}

function navWith(
  getUserMedia: (constraints: { audio: boolean }) => Promise<MicStreamLike>,
): MicNavigatorLike {
  return { mediaDevices: { getUserMedia } };
}

/** Flush microtasks until the capture has created its processor. */
async function waitFor(
  fake: FakeAudio,
  handle: { stop(): void },
): Promise<FakeProcessor> {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
    try {
      return fake.processor();
    } catch {
      // Still waiting for getUserMedia to resolve.
    }
  }
  handle.stop();
  throw new Error('processor was never created');
}

describe('micSupport', () => {
  it('is false when mediaDevices or getUserMedia is missing', () => {
    expect(micSupport(undefined)).toBe(false);
    expect(micSupport({})).toBe(false);
    expect(micSupport({ mediaDevices: {} })).toBe(false);
    expect(
      micSupport({ mediaDevices: { getUserMedia: 'nope' as never } }),
    ).toBe(false);
  });

  it('is true when navigator.mediaDevices.getUserMedia exists', () => {
    const stream = makeStream();
    const nav = navWith(() => Promise.resolve(stream.stream));
    expect(micSupport(nav)).toBe(true);
  });
});

describe('micErrorMessage', () => {
  it('maps each getUserMedia error name to plain English', () => {
    expect(micErrorMessage({ name: 'NotAllowedError' })).toContain(
      'permission was denied',
    );
    expect(micErrorMessage({ name: 'NotFoundError' })).toContain(
      'No microphone was found',
    );
    expect(micErrorMessage({ name: 'NotReadableError' })).toContain(
      'busy or could not be read',
    );
    expect(micErrorMessage({ name: 'SecurityError' })).toContain('https');
    expect(micErrorMessage(new Error('boom'))).toBe('boom');
    expect(micErrorMessage({ name: 'OverconstrainedError' })).toContain(
      'OverconstrainedError',
    );
    expect(micErrorMessage(null)).toBe('Microphone capture failed.');
  });
});

describe('trimPcm', () => {
  function silentToneSilent(): Float32Array {
    const pcm = new Float32Array(12 + 16 + 20);
    // A sub-threshold wiggle inside the leading silence must also be trimmed.
    pcm[3] = 0.001;
    for (let i = 0; i < 16; i += 1) pcm[12 + i] = 0.3 + 0.03 * i;
    return pcm;
  }

  it('keeps exactly the frames between leading and trailing silence', () => {
    const pcm = silentToneSilent();
    const kept = trimPcm(pcm, 8000);
    expect(kept.length).toBe(16);
    expect(Array.from(kept)).toEqual(Array.from(pcm.slice(12, 28)));
    expect(kept[0]).toBeCloseTo(0.3, 6);
    expect(kept[15]).toBeCloseTo(0.75, 6);
  });

  it('honours a raised thresholdDb', () => {
    const pcm = silentToneSilent();
    // -6 dB of the 0.75 peak is about 0.376, dropping 0.30, 0.33 and 0.36.
    const kept = trimPcm(pcm, 8000, -6);
    expect(kept.length).toBe(13);
    expect(kept[0]).toBeCloseTo(0.39, 6);
    expect(kept[12]).toBeCloseTo(0.75, 6);
  });

  it('returns an empty buffer for all-silent and empty input', () => {
    expect(trimPcm(new Float32Array(128), 44100).length).toBe(0);
    expect(trimPcm(new Float32Array(0), 44100).length).toBe(0);
    // A zero sample rate is not a usable buffer.
    expect(trimPcm(new Float32Array([0.5]), 0).length).toBe(0);
  });
});

describe('normalisePcm', () => {
  it('scales the peak to 0.9 by default', () => {
    const out = normalisePcm(new Float32Array([0, 0.2, -0.5, 0.25]));
    expect(out.length).toBe(4);
    expect(peakOf(out)).toBeCloseTo(0.9, 6);
    expect(out[0]).toBe(0);
    expect(out[1]).toBeCloseTo(0.36, 6);
    expect(out[2]).toBeCloseTo(-0.9, 6);
    expect(out[3]).toBeCloseTo(0.45, 6);
  });

  it('keeps relative levels for a custom peak target', () => {
    const out = normalisePcm(new Float32Array([0.25, -0.5]), 0.5);
    expect(peakOf(out)).toBeCloseTo(0.5, 6);
    expect(out[0]).toBeCloseTo(0.25, 6);
    expect(out[1]).toBeCloseTo(-0.5, 6);
  });

  it('leaves a silent buffer silent with no NaN', () => {
    const out = normalisePcm(new Float32Array(8));
    expect(out.length).toBe(8);
    expect(Array.from(out)).toEqual(new Array(8).fill(0));
    for (const value of out) expect(Number.isFinite(value)).toBe(true);
  });
});

describe('captureSample', () => {
  it('captures, trims, normalises and releases the device', async () => {
    const fakeStream = makeStream();
    const fakeAudio = makeAudioCtor();
    const handle = captureSample({
      nav: navWith(() => Promise.resolve(fakeStream.stream)),
      AudioCtx: fakeAudio.AudioCtx,
    });
    const processor = await waitFor(fakeAudio, handle);
    const silent = new Float32Array(24);
    const tone = new Float32Array(16).fill(0.4);
    processor.emit(silent);
    processor.emit(tone);
    processor.emit(silent);
    handle.stop();
    const take = await handle.result;
    expect(take.sampleRate).toBe(44100);
    expect(take.pcm.length).toBe(16);
    expect(peakOf(take.pcm)).toBeCloseTo(0.9, 6);
    expect(fakeStream.track.stops).toBe(1);
    expect(fakeAudio.closed()).toBe(true);
  });

  it('stops itself at maxSeconds without a stop call', async () => {
    const fakeStream = makeStream();
    const fakeAudio = makeAudioCtor();
    const handle = captureSample({
      maxSeconds: 0.02,
      nav: navWith(() => Promise.resolve(fakeStream.stream)),
      AudioCtx: fakeAudio.AudioCtx,
    });
    const processor = await waitFor(fakeAudio, handle);
    processor.emit(new Float32Array(32).fill(0.25));
    const take = await handle.result;
    expect(take.pcm.length).toBe(32);
    expect(peakOf(take.pcm)).toBeCloseTo(0.9, 6);
    expect(fakeStream.track.stops).toBe(1);
    expect(fakeAudio.closed()).toBe(true);
  });

  it('rejects with the honest message when permission is denied', async () => {
    const fakeAudio = makeAudioCtor();
    const handle = captureSample({
      nav: navWith(() => Promise.reject({ name: 'NotAllowedError' })),
      AudioCtx: fakeAudio.AudioCtx,
    });
    await expect(handle.result).rejects.toThrow('permission was denied');
  });

  it('rejects when getUserMedia is missing', async () => {
    const fakeAudio = makeAudioCtor();
    const handle = captureSample({
      nav: {},
      AudioCtx: fakeAudio.AudioCtx,
    });
    await expect(handle.result).rejects.toThrow('not supported');
  });

  it('stops the tracks and closes the context when setup fails', async () => {
    const fakeStream = makeStream();
    const fakeAudio = makeAudioCtor({ failSource: true });
    const handle = captureSample({
      nav: navWith(() => Promise.resolve(fakeStream.stream)),
      AudioCtx: fakeAudio.AudioCtx,
    });
    await expect(handle.result).rejects.toThrow('source unavailable');
    expect(fakeStream.track.stops).toBe(1);
    expect(fakeAudio.closed()).toBe(true);
  });

  it('honours a stop call made before getUserMedia resolves', async () => {
    const fakeStream = makeStream();
    const fakeAudio = makeAudioCtor();
    let release: (stream: MicStreamLike) => void = () => undefined;
    const pending = new Promise<MicStreamLike>((resolve) => {
      release = resolve;
    });
    const handle = captureSample({
      nav: navWith(() => pending),
      AudioCtx: fakeAudio.AudioCtx,
    });
    handle.stop();
    release(fakeStream.stream);
    const take = await handle.result;
    expect(take.pcm.length).toBe(0);
    expect(fakeStream.track.stops).toBe(1);
    expect(fakeAudio.closed()).toBe(true);
  });
});
