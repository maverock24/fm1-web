// AudioWorkletProcessor entry for fm1-web. A thin shell around Kernel: it
// owns no synth math, only the render-block loop, the message queue and the
// frame counter. The module URL is imported by the main thread with
// `?worker&url` and loaded through audioWorklet.addModule.

import { Kernel } from './dsp.ts';
import { defaultPatch } from './patch.ts';
import { MessageQueue, syncReply } from './protocol.ts';
import type { QueuedMessage } from './protocol.ts';
import type { ArpPatch, EffectsPatch, SeqPatch, SeqStep } from './types.ts';

const BLOCK_SIZE = 128;
const REST_VELOCITY = 100;

function silentEffects(): EffectsPatch {
  return {
    filter: { on: false, type: 'lp', cutoff: 0, q: 1 },
    reverb: { on: false, type: 'room', decay: 0, mix: 0 },
    delay: { on: false, decay: 0, rate: 0, mix: 0 },
    distortion: { on: false, gain: 0, tone: 0, level: 100 },
    chorus: { on: false, freq: 0, depth: 0, mix: 0 },
    phaser: { on: false, freq: 0, depth: 0, mix: 0 },
  };
}

function offArp(): ArpPatch {
  return { mode: 'off', octave: 1, gate: 50, tempo: 120, swing: false };
}

function restBank(): SeqStep[] {
  return Array.from({ length: 16 }, () => ({
    note: null,
    velocity: REST_VELOCITY,
  }));
}

function restSeq(): SeqPatch {
  return { bank: 0, banks: [restBank(), restBank()] };
}

function applyMessage(kernel: Kernel, item: QueuedMessage): void {
  const { frame, message } = item;
  switch (message.type) {
    case 'patch':
      kernel.handleEvent({ type: 'setPatch', frame, patch: message.patch });
      break;
    case 'fx':
      kernel.handleEvent({
        type: 'setEffects',
        frame,
        effects: message.effects,
      });
      break;
    case 'arp':
      kernel.handleEvent({ type: 'arp', frame, arp: message.arp });
      break;
    case 'seq':
      kernel.handleEvent({ type: 'seq', frame, seq: message.seq });
      break;
    case 'noteOn':
      kernel.handleEvent({
        type: 'noteOn',
        frame,
        note: message.note,
        velocity: message.velocity,
      });
      break;
    case 'noteOff':
      kernel.handleEvent({ type: 'noteOff', frame, note: message.note });
      break;
    case 'sustain':
      kernel.handleEvent({ type: 'sustain', frame, value: message.value });
      break;
    case 'pitchBend':
      kernel.handleEvent({
        type: 'pitchBend',
        frame,
        semitones: message.semitones,
      });
      break;
    case 'modWheel':
      kernel.handleEvent({ type: 'modWheel', frame, value: message.value });
      break;
    case 'transport':
      kernel.handleEvent({
        type: 'transport',
        frame,
        running: message.running,
      });
      break;
    case 'setMaster':
      kernel.setMasterLevel(message.level);
      break;
    case 'kit':
      kernel.handleEvent({ type: 'setKit', frame, kit: message.kit });
      break;
    case 'sampleLoad':
      kernel.handleEvent({
        type: 'sampleLoad',
        frame,
        id: message.id,
        pcm: message.pcm,
        sampleRate: message.sampleRate,
      });
      break;
    case 'samplePlay':
      kernel.handleEvent({
        type: 'samplePlay',
        frame,
        id: message.id,
        velocity: message.velocity,
        gain: message.gain,
      });
      break;
  }
}

class Fm1Processor extends AudioWorkletProcessor {
  private readonly kernel: Kernel;
  private readonly queue = new MessageQueue();
  private frame = 0;
  private lastVoiceCount = -1;

  constructor() {
    super();
    this.kernel = new Kernel(
      sampleRate,
      defaultPatch(),
      silentEffects(),
      offArp(),
      restSeq(),
    );
    this.port.onmessage = (event: MessageEvent) => {
      // Answer sync requests directly on the port; they never reach the kernel.
      const reply = syncReply(event.data);
      if (reply !== null) {
        this.port.postMessage(reply);
        return;
      }
      this.queue.push(event.data, this.frame);
    };
  }

  process(
    _inputs: Float32Array[][],
    outputs: Float32Array[][],
    _parameters: Record<string, Float32Array>,
  ): boolean {
    const output = outputs[0];
    const left = output?.[0];
    const right = output?.[1];
    if (left === undefined || right === undefined) return true;
    const blockLength = left.length > 0 ? left.length : BLOCK_SIZE;
    const due = this.queue.drain(this.frame, this.frame + blockLength);
    for (const item of due) applyMessage(this.kernel, item);
    this.kernel.renderInto(left, right, blockLength, this.frame);
    this.frame += blockLength;
    // Report the engine's own active-voice count back to the main thread at
    // most once per render block, and only when it changed.
    const voiceCount = this.kernel.getActiveVoiceCount();
    if (voiceCount !== this.lastVoiceCount) {
      this.lastVoiceCount = voiceCount;
      this.port.postMessage({ type: 'voices', count: voiceCount });
    }
    return true;
  }
}

registerProcessor('fm1-processor', Fm1Processor);
