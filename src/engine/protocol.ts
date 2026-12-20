// Message protocol between the main thread and the fm1-processor worklet,
// plus the frame-ordered queue that hands due messages to a render block.
// Pure TypeScript: no Web Audio, no DOM, no Math.random.

import type {
  ArpPatch,
  EffectsPatch,
  KitPatch,
  Patch,
  SeqPatch,
} from './types.ts';

/** Handshake request that the worklet answers directly on its port. */
export interface SyncMessage {
  type: 'sync';
  id: number;
  frame?: number;
}

/** Handshake reply posted back by the worklet processor. */
export interface AckMessage {
  type: 'ack';
  id: number;
}

/**
 * Voice-count report posted by the worklet processor after a render block;
 * sent only when `kernel.getVoices().length` changed.
 */
export interface VoicesMessage {
  type: 'voices';
  count: number;
}

/**
 * Messages the main thread posts to the worklet. `frame` is the absolute
 * sample frame the message is due at; when it is absent the message applies
 * at the next render block.
 */
export type WorkletMessage =
  | { type: 'patch'; patch: Patch; frame?: number }
  | { type: 'fx'; effects: EffectsPatch; frame?: number }
  | { type: 'arp'; arp: ArpPatch; frame?: number }
  | { type: 'seq'; seq: SeqPatch; frame?: number }
  | { type: 'noteOn'; note: number; velocity: number; frame?: number }
  | { type: 'noteOff'; note: number; frame?: number }
  | { type: 'sustain'; value: number; frame?: number }
  | { type: 'pitchBend'; semitones: number; frame?: number }
  | { type: 'modWheel'; value: number; frame?: number }
  | { type: 'transport'; running: boolean; frame?: number }
  | { type: 'setMaster'; level: number; frame?: number }
  | { type: 'kit'; kit: KitPatch | null; frame?: number }
  | {
      type: 'sampleLoad';
      id: string;
      pcm: Float32Array;
      sampleRate: number;
      frame?: number;
    }
  | {
      type: 'samplePlay';
      id: string;
      velocity: number;
      gain?: number;
      frame?: number;
    }
  | SyncMessage;

/** A protocol message with a required frame deadline. */
export type ScheduledMessage = WorkletMessage & { frame: number };

/** A message taken from the queue together with its resolved frame. */
export interface QueuedMessage {
  frame: number;
  message: WorkletMessage;
}

/** Payload types that feed the kernel queue; `sync` is a port handshake. */
const MESSAGE_TYPES: ReadonlySet<string> = new Set([
  'patch',
  'fx',
  'arp',
  'seq',
  'noteOn',
  'noteOff',
  'sustain',
  'pitchBend',
  'modWheel',
  'transport',
  'setMaster',
  'kit',
  'sampleLoad',
  'samplePlay',
]);

/** True when `raw` is a worklet sync request. */
export function isSyncMessage(raw: unknown): raw is SyncMessage {
  if (typeof raw !== 'object' || raw === null) return false;
  const message = raw as { type?: unknown; id?: unknown };
  return (
    message.type === 'sync' &&
    typeof message.id === 'number' &&
    Number.isFinite(message.id)
  );
}

/** Reply to a sync request, or null when the payload is not a sync message. */
export function syncReply(raw: unknown): AckMessage | null {
  return isSyncMessage(raw) ? { type: 'ack', id: raw.id } : null;
}

/** True when `raw` is an ack posted by the worklet processor. */
export function isAckMessage(raw: unknown): raw is AckMessage {
  if (typeof raw !== 'object' || raw === null) return false;
  const message = raw as { type?: unknown; id?: unknown };
  return (
    message.type === 'ack' &&
    typeof message.id === 'number' &&
    Number.isFinite(message.id)
  );
}

/** True when `raw` is a voice-count report posted by the worklet processor. */
export function isVoicesMessage(raw: unknown): raw is VoicesMessage {
  if (typeof raw !== 'object' || raw === null) return false;
  const message = raw as { type?: unknown; count?: unknown };
  return (
    message.type === 'voices' &&
    typeof message.count === 'number' &&
    Number.isInteger(message.count) &&
    message.count >= 0
  );
}

function parseMessage(raw: unknown): WorkletMessage | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const type = (raw as { type?: unknown }).type;
  if (typeof type !== 'string' || !MESSAGE_TYPES.has(type)) return null;
  return raw as WorkletMessage;
}

function resolveFrame(message: WorkletMessage, fallback: number): number {
  const now = Number.isFinite(fallback) ? Math.floor(fallback) : 0;
  const frame = message.frame;
  if (typeof frame !== 'number' || !Number.isFinite(frame)) return now;
  return Math.floor(frame);
}

/**
 * Queue of postMessage payloads ordered by frame. Equal frames keep their
 * insertion order. Unknown message types are dropped silently because the
 * port carries arbitrary structured clones.
 */
export class MessageQueue {
  private pending: QueuedMessage[] = [];

  /** Number of messages still waiting for a later block. */
  get length(): number {
    return this.pending.length;
  }

  /**
   * Accept a raw payload. `nowFrame` is the deadline for a message that
   * carries no frame of its own.
   */
  push(raw: unknown, nowFrame = 0): void {
    const message = parseMessage(raw);
    if (message === null) return;
    const frame = resolveFrame(message, nowFrame);
    let index = this.pending.length;
    while (index > 0 && this.pending[index - 1].frame > frame) index -= 1;
    this.pending.splice(index, 0, { frame, message });
  }

  /**
   * Remove and return every message due at or before `blockEnd`, in queue
   * order. A message whose frame is already before `blockStart` is clamped to
   * `blockStart`; messages beyond `blockEnd` stay queued.
   */
  drain(blockStart: number, blockEnd: number): QueuedMessage[] {
    const due: QueuedMessage[] = [];
    while (this.pending.length > 0 && this.pending[0].frame <= blockEnd) {
      const item = this.pending.shift();
      if (item === undefined) break;
      const frame = item.frame < blockStart ? blockStart : item.frame;
      due.push({ frame, message: item.message });
    }
    return due;
  }
}
