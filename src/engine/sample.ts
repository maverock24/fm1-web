// Pure one-shot PCM sample player for fm1-web. Bounded pool of
// MAX_SAMPLE_VOICES voices, one-shot triggers with the oldest voice stolen
// when the pool is full. Playback runs at the player's target render rate
// (constructor argument, 44100 when omitted): a sample whose source sampleRate
// equals that rate plays 1:1 with no interpolation, otherwise playback is
// resampled linearly so its pitch and duration stay true across rates (for
// example 44100 Hz kit WAVs inside a 48000 Hz AudioContext). No Web Audio, no
// DOM, no timers and no Math.random.
//
// API notes (plan S8):
// - new SamplePlayer(targetSampleRate?) sets the rate render() outputs at;
//   non-finite or non-positive values fall back to 44100.
// - load(id, pcm, sampleRate) replaces any existing sample for `id`; frames
//   are source-rate PCM frames and are resampled when sampleRate differs from
//   the render rate.
// - trigger(id, opts, frame) returns false for an unknown id, an empty buffer
//   or an empty trimmed range; trimStart/trimEnd are source PCM frame indices.
//   Gain clamps to 0..1, velocity 0..127 maps to 0..1. Non-finite inputs are
//   treated as zero so the output stays NaN-free.
// - render(frames, startFrame?) returns a fresh mono buffer holding the mix
//   beginning at absolute frame `startFrame` (or the internal counter when
//   omitted) and drops voices at trimEnd, buffer end or the render boundary.
//   A resampled voice lasts ceil((trimEnd - trimStart) * renderRate /
//   sampleRate) output frames.
// - stopAll() cuts every voice; unload(id) only removes the sample from the
//   lookup table (already sounding voices keep their buffer reference).

export const MAX_SAMPLE_VOICES = 8;

export interface SampleTriggerOptions {
  gain: number;
  velocity: number;
  trimStart?: number;
  trimEnd?: number;
}

interface LoadedSample {
  pcm: Float32Array;
  sampleRate: number;
}

interface SampleVoice {
  sample: LoadedSample;
  startFrame: number;
  trimStart: number;
  trimEnd: number;
  /** Output frames the trimmed source lasts at the player's render rate. */
  lengthFrames: number;
  /** gain * velocity, both already scaled to 0..1. */
  amp: number;
  seq: number;
}

function sanitizeSampleRate(sampleRate: number): number {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return 44100;
  return sampleRate;
}

function finiteFrame(value: number): number {
  return Number.isFinite(value) ? Math.floor(value) : 0;
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function clampTrim(
  value: number | undefined,
  fallback: number,
  max: number,
): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(0, Math.floor(value)));
}

function voiceEndFrame(voice: SampleVoice): number {
  return voice.startFrame + voice.lengthFrames;
}

export class SamplePlayer {
  private readonly renderSampleRate: number;
  private readonly samples = new Map<string, LoadedSample>();
  private readonly slots: (SampleVoice | null)[] = [];
  private cursor = 0;
  private seq = 0;
  /** Frame counter used when render() is called without an absolute start. */
  private renderFrame = 0;

  constructor(targetSampleRate = 44100) {
    this.renderSampleRate = sanitizeSampleRate(targetSampleRate);
    for (let i = 0; i < MAX_SAMPLE_VOICES; i++) this.slots.push(null);
  }

  /**
   * Store or replace the PCM for `id`. `sampleRate` is the PCM's source rate;
   * playback resamples when it differs from the render rate.
   */
  load(id: string, pcm: Float32Array, sampleRate: number): void {
    this.samples.set(id, {
      pcm,
      sampleRate: sanitizeSampleRate(sampleRate),
    });
  }

  /** Remove a loaded sample from the lookup table. */
  unload(id: string): void {
    this.samples.delete(id);
  }

  /** Loaded sample ids in insertion order. */
  ids(): string[] {
    return [...this.samples.keys()];
  }

  /**
   * Start a one-shot voice for `id` at absolute `frame`. Returns false for an
   * unknown id or a zero-length trimmed region; steals the oldest voice when
   * all MAX_SAMPLE_VOICES slots are busy.
   */
  trigger(id: string, opts: SampleTriggerOptions, frame: number): boolean {
    const sample = this.samples.get(id);
    if (sample === undefined || sample.pcm.length === 0) return false;
    const length = sample.pcm.length;
    const trimStart = clampTrim(opts.trimStart, 0, length);
    const trimEnd = clampTrim(opts.trimEnd, length, length);
    if (trimEnd <= trimStart) return false;
    const start = finiteFrame(frame);

    // Free slots whose voice has already played out by this frame.
    for (let i = 0; i < MAX_SAMPLE_VOICES; i++) {
      const voice = this.slots[i];
      if (voice !== null && voiceEndFrame(voice) <= start) this.slots[i] = null;
    }

    let target = -1;
    for (let i = 0; i < MAX_SAMPLE_VOICES; i++) {
      const idx = (this.cursor + i) % MAX_SAMPLE_VOICES;
      if (this.slots[idx] === null) {
        target = idx;
        break;
      }
    }
    if (target === -1) {
      let oldestSeq = Infinity;
      target = 0;
      for (let i = 0; i < MAX_SAMPLE_VOICES; i++) {
        const voice = this.slots[i];
        if (voice !== null && voice.seq < oldestSeq) {
          oldestSeq = voice.seq;
          target = i;
        }
      }
    }

    const gain = clampUnit(opts.gain);
    const velocity = clampUnit(opts.velocity / 127);
    const span = trimEnd - trimStart;
    const lengthFrames =
      sample.sampleRate === this.renderSampleRate
        ? span
        : Math.max(
            1,
            Math.ceil((span * this.renderSampleRate) / sample.sampleRate),
          );
    this.slots[target] = {
      sample,
      startFrame: start,
      trimStart,
      trimEnd,
      lengthFrames,
      amp: gain * velocity,
      seq: this.seq++,
    };
    this.cursor = (target + 1) % MAX_SAMPLE_VOICES;
    return true;
  }

  /** Number of voices currently occupying a slot. */
  get activeCount(): number {
    let count = 0;
    for (let i = 0; i < MAX_SAMPLE_VOICES; i++) {
      if (this.slots[i] !== null) count += 1;
    }
    return count;
  }

  /** Cut every sounding voice immediately. */
  stopAll(): void {
    for (let i = 0; i < MAX_SAMPLE_VOICES; i++) this.slots[i] = null;
  }

  /**
   * Mix all active voices into a fresh mono buffer of `frames` samples,
   * beginning at absolute frame `startFrame` (or the internal counter when
   * omitted). Voices are freed once the render passes their end frame.
   */
  render(frames: number, startFrame?: number): Float32Array {
    const count =
      Number.isFinite(frames) && frames > 0 ? Math.floor(frames) : 0;
    const mixed = new Float32Array(count);
    const start =
      typeof startFrame === 'number' && Number.isFinite(startFrame)
        ? Math.floor(startFrame)
        : this.renderFrame;
    const end = start + count;
    for (let i = 0; i < MAX_SAMPLE_VOICES; i++) {
      const voice = this.slots[i];
      if (voice === null) continue;
      const voiceEnd = voiceEndFrame(voice);
      const from = Math.max(start, voice.startFrame);
      const to = Math.min(end, voiceEnd);
      const exact = voice.sample.sampleRate === this.renderSampleRate;
      const step = voice.sample.sampleRate / this.renderSampleRate;
      for (let abs = from; abs < to; abs++) {
        let value: number;
        if (exact) {
          const index = voice.trimStart + (abs - voice.startFrame);
          value = voice.sample.pcm[index];
        } else {
          const position =
            voice.trimStart + (abs - voice.startFrame) * step;
          if (position >= voice.trimEnd) continue;
          const i0 = Math.floor(position);
          const i1 =
            i0 + 1 < voice.trimEnd ? i0 + 1 : voice.trimEnd - 1;
          const frac = position - i0;
          const raw0 = voice.sample.pcm[i0];
          const raw1 = voice.sample.pcm[i1];
          const a = Number.isFinite(raw0) ? raw0 : 0;
          const b = Number.isFinite(raw1) ? raw1 : 0;
          value = a + (b - a) * frac;
        }
        if (Number.isFinite(value)) mixed[abs - start] += value * voice.amp;
      }
      if (end >= voiceEnd) this.slots[i] = null;
    }
    this.renderFrame = end;
    return mixed;
  }
}
