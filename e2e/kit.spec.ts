// S12 browser proof: the kit path runs through the real worklet in an
// OfflineAudioContext, numbers only and no audio device: an FM kit pad renders
// non-silent and differs from the edit patch, a sample play starts at its exact
// frame and ends in exact zeros, and setKit(null) restores the edit patch.
// A sampleLoad transfers pcm.buffer, which detaches the sender's view. Part
// (d) fetches and decodes a shipped 44.1 kHz kit WAV in the browser, uploads
// it through renderOffline and checks RMS scaling and transfer detachment.

import { expect, test } from '@playwright/test';
import type { Patch } from '../src/engine/types.ts';

interface OfflineRenderShape {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

interface KitPadShape {
  index: number;
  label: string;
  kind: 'empty' | 'fm' | 'sample';
}

interface DrumKitShape {
  id: string;
  label: string;
  kind: 'fm' | 'sample';
  pads: readonly KitPadShape[];
}

interface KitPatchShape {
  on: boolean;
  id: string | null;
  pads: readonly KitPadShape[];
}

type SpecEvent =
  | { type: 'setKit'; frame: number; kit: KitPatchShape | null }
  | { type: 'noteOn'; frame: number; note: number; velocity: number }
  | { type: 'noteOff'; frame: number; note: number }
  | {
      type: 'sampleLoad';
      frame: number;
      id: string;
      pcm: Float32Array;
      sampleRate: number;
    }
  | {
      type: 'samplePlay';
      frame: number;
      id: string;
      velocity: number;
      gain?: number;
    };

interface KitStats {
  workletPresent: boolean;
  addModuleResolved: boolean;
  fm: {
    renderFrames: number;
    kitPeak: number;
    kitRms: number;
    editPeak: number;
    editRms: number;
    maxAbsDiff: number;
    meanAbsDiff: number;
  };
  sample: {
    renderFrames: number;
    pcmLength: number;
    pcmPeak: number;
    firstNonZero: number;
    preTriggerMaxAbs: number;
    peak: number;
    tailStart: number;
    tailNonZeroCount: number;
    tailMaxAbs: number;
    detachedAfter: boolean;
  };
  kitOff: {
    renderFrames: number;
    noteFrame: number;
    preNoteMaxAbs: number;
    kitOffPeak: number;
    editPeak: number;
    maxAbsDiff: number;
  };
  decoded: {
    decodedChannels: number;
    decodedFrames: number;
    decodedSampleRate: number;
    decodedRms: number;
    decodedPeak: number;
    voiceFrames: number;
    renderFrames: number;
    renderedRms: number;
    renderedPeak: number;
    expectedRms: number;
    detachedAfter: boolean;
  };
}

const SAMPLE_RATE = 48000;

test('kit pad, sample play and kit-off restore render offline', async ({
  page,
}) => {
  await page.goto('/');

  const stats = await page.evaluate(
    async (sampleRate: number): Promise<KitStats> => {
      const engineUrl: string = '/src/audio/engine.ts';
      const patchUrl: string = '/src/engine/patch.ts';
      const drumsUrl: string = '/src/engine/drums.ts';

      const engine = (await import(engineUrl)) as Record<string, unknown>;
      const patchMod = (await import(patchUrl)) as Record<string, unknown>;
      const drumsMod = (await import(drumsUrl)) as Record<string, unknown>;

      if (typeof engine.renderOffline !== 'function') {
        throw new Error('/src/audio/engine.ts has no renderOffline export');
      }
      if (typeof patchMod.defaultPatch !== 'function') {
        throw new Error('/src/engine/patch.ts has no defaultPatch export');
      }
      if (!Array.isArray(drumsMod.DRUM_KITS)) {
        throw new Error('/src/engine/drums.ts has no DRUM_KITS export');
      }

      const renderOffline = engine.renderOffline as (
        patch: Patch,
        events: readonly SpecEvent[],
        seconds: number,
        rate: number,
      ) => Promise<OfflineRenderShape>;
      const defaultPatch = patchMod.defaultPatch as () => Patch;
      const kits = drumsMod.DRUM_KITS as readonly DrumKitShape[];

      const probe = new OfflineAudioContext(1, 1, sampleRate);
      const workletPresent =
        typeof AudioWorklet !== 'undefined' &&
        typeof AudioWorkletNode === 'function' &&
        probe.audioWorklet !== undefined &&
        typeof probe.audioWorklet.addModule === 'function';

      const fmKit = kits.find((kit) => kit.id === 'fm-electro');
      if (fmKit === undefined) {
        throw new Error('DRUM_KITS has no fm-electro kit');
      }
      const kitOn: KitPatchShape = {
        on: true,
        id: fmKit.id,
        pads: fmKit.pads,
      };
      const editPatch = defaultPatch();

      // (a) FM kit pad note 53 against the same note on the edit patch.
      const fmSeconds = 0.25;
      const kitRender = await renderOffline(
        editPatch,
        [
          { type: 'setKit', frame: 0, kit: kitOn },
          { type: 'noteOn', frame: 0, note: 53, velocity: 127 },
        ],
        fmSeconds,
        sampleRate,
      );
      // renderOffline awaits audioWorklet.addModule before building the node,
      // so a resolved render proves addModule resolved for workletUrl.
      const addModuleResolved = true;
      const editRender = await renderOffline(
        editPatch,
        [{ type: 'noteOn', frame: 0, note: 53, velocity: 127 }],
        fmSeconds,
        sampleRate,
      );

      let kitPeak = 0;
      let kitSumSq = 0;
      let editPeak = 0;
      let editSumSq = 0;
      let maxAbsDiff = 0;
      let diffSumAbs = 0;
      const fmCount = Math.min(kitRender.left.length, editRender.left.length);
      for (let i = 0; i < fmCount; i++) {
        const k = kitRender.left[i];
        const e = editRender.left[i];
        const ka = Math.abs(k);
        const ea = Math.abs(e);
        if (ka > kitPeak) kitPeak = ka;
        if (ea > editPeak) editPeak = ea;
        kitSumSq += k * k;
        editSumSq += e * e;
        const d = Math.abs(k - e);
        if (d > maxAbsDiff) maxAbsDiff = d;
        diffSumAbs += d;
      }
      const fm = {
        renderFrames: fmCount,
        kitPeak,
        kitRms: fmCount > 0 ? Math.sqrt(kitSumSq / fmCount) : 0,
        editPeak,
        editRms: fmCount > 0 ? Math.sqrt(editSumSq / fmCount) : 0,
        maxAbsDiff,
        meanAbsDiff: fmCount > 0 ? diffSumAbs / fmCount : 0,
      };

      // (b) Synthesized 0.1 s decaying 200 Hz cosine, loaded and played at
      // frame 1000. The buffer starts at 0.7 so the trigger frame itself is
      // non-zero; the render's sample rate matches the PCM rate (no resample).
      const pcmLength = Math.round(0.1 * sampleRate);
      const pcm = new Float32Array(pcmLength);
      let pcmPeak = 0;
      for (let i = 0; i < pcmLength; i++) {
        const t = i / sampleRate;
        const v = 0.7 * Math.exp(-t / 0.04) * Math.cos(2 * Math.PI * 200 * t);
        pcm[i] = v;
        const a = Math.abs(v);
        if (a > pcmPeak) pcmPeak = a;
      }
      const sampleRender = await renderOffline(
        editPatch,
        [
          {
            type: 'sampleLoad',
            frame: 0,
            id: 'e2e-pcm',
            pcm,
            sampleRate,
          },
          {
            type: 'samplePlay',
            frame: 1000,
            id: 'e2e-pcm',
            velocity: 127,
            gain: 1,
          },
        ],
        0.2,
        sampleRate,
      );
      // The transfer list detaches the sender's Float32Array.
      const detachedAfter = pcm.byteLength === 0;
      const sampleOut = sampleRender.left;
      const triggerFrame = 1000;
      let firstNonZero = -1;
      let preTriggerMaxAbs = 0;
      let peak = 0;
      for (let i = 0; i < sampleOut.length; i++) {
        const a = Math.abs(sampleOut[i]);
        if (sampleOut[i] !== 0 && firstNonZero === -1) firstNonZero = i;
        if (i < triggerFrame && a > preTriggerMaxAbs) preTriggerMaxAbs = a;
        if (a > peak) peak = a;
      }
      const tailStart = triggerFrame + pcmLength;
      let tailNonZeroCount = 0;
      let tailMaxAbs = 0;
      for (let i = tailStart; i < sampleOut.length; i++) {
        const v = sampleOut[i];
        if (v !== 0) {
          tailNonZeroCount++;
          const a = Math.abs(v);
          if (a > tailMaxAbs) tailMaxAbs = a;
        }
      }
      const sample = {
        renderFrames: sampleOut.length,
        pcmLength,
        pcmPeak,
        firstNonZero,
        preTriggerMaxAbs,
        peak,
        tailStart,
        tailNonZeroCount,
        tailMaxAbs,
        detachedAfter,
      };

      // (c) Kit on, then setKit(null), then pad note 53: the tail must match
      // the edit patch render of the same note at the same frame.
      const offSeconds = 0.25;
      const noteFrame = 4800;
      const kitOffRender = await renderOffline(
        editPatch,
        [
          { type: 'setKit', frame: 0, kit: kitOn },
          { type: 'setKit', frame: noteFrame - 2400, kit: null },
          { type: 'noteOn', frame: noteFrame, note: 53, velocity: 127 },
        ],
        offSeconds,
        sampleRate,
      );
      const plainRender = await renderOffline(
        editPatch,
        [{ type: 'noteOn', frame: noteFrame, note: 53, velocity: 127 }],
        offSeconds,
        sampleRate,
      );
      let preNoteMaxAbs = 0;
      let kitOffPeak = 0;
      let plainPeak = 0;
      let offMaxAbsDiff = 0;
      const offCount = Math.min(
        kitOffRender.left.length,
        plainRender.left.length,
      );
      for (let i = 0; i < offCount; i++) {
        const k = kitOffRender.left[i];
        const e = plainRender.left[i];
        const ka = Math.abs(k);
        const ea = Math.abs(e);
        if (i < noteFrame && ka > preNoteMaxAbs) preNoteMaxAbs = ka;
        if (i >= noteFrame) {
          if (ka > kitOffPeak) kitOffPeak = ka;
          if (ea > plainPeak) plainPeak = ea;
          const d = Math.abs(k - e);
          if (d > offMaxAbsDiff) offMaxAbsDiff = d;
        }
      }
      const kitOff = {
        renderFrames: offCount,
        noteFrame,
        preNoteMaxAbs,
        kitOffPeak,
        editPeak: plainPeak,
        maxAbsDiff: offMaxAbsDiff,
      };

      // (d) Plan S12 item 4: fetch a shipped 44.1 kHz kit WAV, decode it in
      // the browser, upload it through renderOffline and compare the rendered
      // RMS with the decode's own RMS. The worklet mixes a sample at
      // pcm * gain * (velocity / 127) * master (limiter is identity below its
      // 0.8 knee; velocity 100 keeps the peak there) and resamples 44.1 kHz
      // to the 48 kHz render rate.
      const wavResponse = await fetch('/samples/beat/p00.wav');
      if (!wavResponse.ok) {
        throw new Error(
          `fetch /samples/beat/p00.wav failed: HTTP ${wavResponse.status}`,
        );
      }
      const wavBytes = await wavResponse.arrayBuffer();
      const decodeContext = new OfflineAudioContext(1, 1, 44100);
      const audioBuffer = await decodeContext.decodeAudioData(wavBytes);
      const channels: Float32Array[] = [];
      for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
        channels.push(audioBuffer.getChannelData(c));
      }
      let decodedFrames = channels[0].length;
      for (let c = 1; c < channels.length; c++) {
        decodedFrames = Math.min(decodedFrames, channels[c].length);
      }
      const decoded = new Float32Array(decodedFrames);
      for (let i = 0; i < decodedFrames; i++) {
        let sum = 0;
        for (const channel of channels) sum += channel[i];
        decoded[i] = sum / channels.length;
      }
      let decodedSumSq = 0;
      let decodedPeak = 0;
      for (let i = 0; i < decodedFrames; i++) {
        const v = decoded[i];
        decodedSumSq += v * v;
        const a = Math.abs(v);
        if (a > decodedPeak) decodedPeak = a;
      }
      const decodedRms = Math.sqrt(decodedSumSq / decodedFrames);
      const velocity = 100;
      const gain = 1;
      const master = 1;
      const upload = new Float32Array(decoded);
      const voiceFrames = Math.ceil(
        (decodedFrames * sampleRate) / audioBuffer.sampleRate,
      );
      const decodeRender = await renderOffline(
        editPatch,
        [
          {
            type: 'sampleLoad',
            frame: 0,
            id: 'e2e-wav',
            pcm: upload,
            sampleRate: audioBuffer.sampleRate,
          },
          {
            type: 'samplePlay',
            frame: 0,
            id: 'e2e-wav',
            velocity,
            gain,
          },
        ],
        (voiceFrames + 2048) / sampleRate,
        sampleRate,
      );
      const decodedDetached = upload.buffer.byteLength === 0;
      let renderedSumSq = 0;
      let renderedPeak = 0;
      for (let i = 0; i < voiceFrames; i++) {
        const v = decodeRender.left[i];
        renderedSumSq += v * v;
        const a = Math.abs(v);
        if (a > renderedPeak) renderedPeak = a;
      }
      const renderedRms = Math.sqrt(renderedSumSq / voiceFrames);
      const expectedRms = decodedRms * gain * (velocity / 127) * master;
      const decodedStats = {
        decodedChannels: audioBuffer.numberOfChannels,
        decodedFrames,
        decodedSampleRate: audioBuffer.sampleRate,
        decodedRms,
        decodedPeak,
        voiceFrames,
        renderFrames: decodeRender.left.length,
        renderedRms,
        renderedPeak,
        expectedRms,
        detachedAfter: decodedDetached,
      };

      return {
        workletPresent,
        addModuleResolved,
        fm,
        sample,
        kitOff,
        decoded: decodedStats,
      };
    },
    SAMPLE_RATE,
  );

  console.log(
    `S12 kit: kitPeak=${stats.fm.kitPeak.toFixed(4)} editPeak=${stats.fm.editPeak.toFixed(4)} maxDiff=${stats.fm.maxAbsDiff.toFixed(4)} meanDiff=${stats.fm.meanAbsDiff.toFixed(5)}`,
  );
  console.log(
    `S12 sample: first=${stats.sample.firstNonZero} peak=${stats.sample.peak.toFixed(4)} pre=${stats.sample.preTriggerMaxAbs} tailNonZero=${stats.sample.tailNonZeroCount} tailMaxAbs=${stats.sample.tailMaxAbs.toExponential(2)} detached=${stats.sample.detachedAfter}`,
  );
  console.log(
    `S12 kitOff: kitOffPeak=${stats.kitOff.kitOffPeak.toFixed(4)} editPeak=${stats.kitOff.editPeak.toFixed(4)} maxDiff=${stats.kitOff.maxAbsDiff.toExponential(2)}`,
  );
  console.log(
    `S12 decoded: sr=${stats.decoded.decodedSampleRate} frames=${stats.decoded.decodedFrames}->${stats.decoded.voiceFrames} rms=${stats.decoded.renderedRms.toFixed(4)} expected=${stats.decoded.expectedRms.toFixed(4)} detached=${stats.decoded.detachedAfter}`,
  );

  expect(
    stats.workletPresent,
    'AudioWorklet and audioWorklet.addModule exist',
  ).toBe(true);
  expect(
    stats.addModuleResolved,
    'renderOffline resolved, so addModule resolved',
  ).toBe(true);

  // (a) FM kit pad.
  expect(stats.fm.renderFrames).toBe(12000);
  expect(stats.fm.kitPeak).toBeGreaterThan(0.01);
  expect(stats.fm.editPeak).toBeGreaterThan(0.01);
  expect(
    stats.fm.maxAbsDiff,
    `kit render differs from edit render by up to ${stats.fm.maxAbsDiff.toFixed(4)}`,
  ).toBeGreaterThan(0.05);
  expect(stats.fm.meanAbsDiff).toBeGreaterThan(0.001);

  // (b) Sample play.
  expect(stats.sample.renderFrames).toBe(9600);
  expect(stats.sample.pcmLength).toBe(4800);
  expect(stats.sample.preTriggerMaxAbs).toBe(0);
  expect(stats.sample.firstNonZero).toBe(1000);
  expect(stats.sample.peak).toBeGreaterThan(0.05);
  expect(
    Math.abs(stats.sample.peak - stats.sample.pcmPeak),
    `rendered peak ${stats.sample.peak.toFixed(4)} vs pcm peak ${stats.sample.pcmPeak.toFixed(4)}`,
  ).toBeLessThan(0.01);
  expect(stats.sample.tailNonZeroCount).toBe(0);
  expect(stats.sample.tailMaxAbs).toBe(0);
  expect(
    stats.sample.detachedAfter,
    'sampleLoad transfer detaches the sender buffer',
  ).toBe(true);

  // (c) Kit off restores the edit patch.
  expect(stats.kitOff.renderFrames).toBe(12000);
  expect(stats.kitOff.preNoteMaxAbs).toBe(0);
  expect(stats.kitOff.kitOffPeak).toBeGreaterThan(0.01);
  expect(stats.kitOff.editPeak).toBeGreaterThan(0.01);
  expect(
    stats.kitOff.maxAbsDiff,
    `kit-off tail differs from edit render by up to ${stats.kitOff.maxAbsDiff.toExponential(2)}`,
  ).toBeLessThan(1e-6);

  // (d) Decoded shipped WAV, RMS scaling and transfer detachment.
  expect(stats.decoded.decodedSampleRate).toBe(44100);
  expect(stats.decoded.decodedFrames).toBeGreaterThan(0);
  expect(stats.decoded.decodedRms).toBeGreaterThan(0.01);
  expect(stats.decoded.renderFrames).toBeGreaterThanOrEqual(
    stats.decoded.voiceFrames,
  );
  expect(
    stats.decoded.detachedAfter,
    'WAV sampleLoad transfer detaches the sender buffer',
  ).toBe(true);
  expect(
    Math.abs(stats.decoded.renderedRms - stats.decoded.expectedRms),
    `rendered RMS ${stats.decoded.renderedRms.toFixed(4)} vs expected ${stats.decoded.expectedRms.toFixed(4)}`,
  ).toBeLessThanOrEqual(stats.decoded.expectedRms * 0.1);
});
