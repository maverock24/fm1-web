import { describe, expect, it } from 'vitest';
import {
  MessageQueue,
  isAckMessage,
  isSyncMessage,
  isVoicesMessage,
  syncReply,
} from './protocol.ts';
import type { VoicesMessage, WorkletMessage } from './protocol.ts';

describe('MessageQueue', () => {
  it('sorts messages by frame', () => {
    const queue = new MessageQueue();
    queue.push({ type: 'noteOff', note: 69, frame: 30 });
    queue.push({ type: 'noteOn', note: 60, velocity: 100, frame: 10 });
    queue.push({ type: 'sustain', value: 127, frame: 20 });

    const due = queue.drain(0, 100);
    expect(due.map((item) => item.frame)).toEqual([10, 20, 30]);
    expect(due.map((item) => item.message.type)).toEqual([
      'noteOn',
      'sustain',
      'noteOff',
    ]);
    expect(queue.length).toBe(0);
  });

  it('accepts pitchBend and modWheel messages and sorts them by frame', () => {
    const queue = new MessageQueue();
    queue.push({ type: 'modWheel', value: 64, frame: 20 });
    queue.push({ type: 'pitchBend', semitones: 12, frame: 10 });

    const due = queue.drain(0, 128);
    expect(due.map((item) => item.frame)).toEqual([10, 20]);
    expect(due.map((item) => item.message.type)).toEqual([
      'pitchBend',
      'modWheel',
    ]);
  });

  it('keeps insertion order for equal frames', () => {
    const queue = new MessageQueue();
    queue.push({ type: 'noteOn', note: 60, velocity: 100, frame: 5 });
    queue.push({ type: 'noteOn', note: 64, velocity: 100, frame: 5 });
    queue.push({ type: 'noteOn', note: 67, velocity: 100, frame: 5 });

    const due = queue.drain(0, 128);
    expect(due).toHaveLength(3);
    expect(
      due.map((item) => (item.message.type === 'noteOn' ? item.message.note : -1)),
    ).toEqual([60, 64, 67]);
  });

  it('ignores unknown message types without throwing', () => {
    const queue = new MessageQueue();
    expect(() => {
      queue.push({ type: 'bogus', frame: 0 });
      queue.push({ frame: 0 });
      queue.push(null);
      queue.push(undefined);
      queue.push(42);
      queue.push('noteOn');
    }).not.toThrow();
    expect(queue.length).toBe(0);
    expect(queue.drain(0, 128)).toEqual([]);

    queue.push({ type: 'noteOn', note: 69, velocity: 100, frame: 0 });
    expect(queue.drain(0, 128)).toHaveLength(1);
  });

  it('clamps an event whose frame is in the past to the block start', () => {
    const queue = new MessageQueue();
    queue.push({ type: 'noteOn', note: 69, velocity: 100, frame: 10 });

    const due = queue.drain(2000, 2128);
    expect(due).toHaveLength(1);
    expect(due[0].frame).toBe(2000);
    expect(due[0].message.type).toBe('noteOn');
    expect(queue.length).toBe(0);
  });

  it('leaves an event beyond the block end queued', () => {
    const queue = new MessageQueue();
    queue.push({ type: 'noteOff', note: 69, frame: 500 });

    expect(queue.drain(0, 128)).toEqual([]);
    expect(queue.length).toBe(1);
    expect(queue.drain(256, 384)).toEqual([]);
    expect(queue.length).toBe(1);

    const due = queue.drain(384, 512);
    expect(due).toHaveLength(1);
    expect(due[0].frame).toBe(500);
    expect(due[0].message.type).toBe('noteOff');
    expect(queue.length).toBe(0);
  });

  it('recognises sync requests, replies with an ack and keeps them out of the kernel queue', () => {
    const sync = { type: 'sync', id: 7 };
    expect(isSyncMessage(sync)).toBe(true);
    expect(isSyncMessage({ type: 'sync' })).toBe(false);
    expect(isSyncMessage({ type: 'sync', id: Number.NaN })).toBe(false);
    expect(syncReply(sync)).toEqual({ type: 'ack', id: 7 });
    expect(syncReply({ type: 'noteOn', note: 60, velocity: 100 })).toBeNull();
    expect(isAckMessage({ type: 'ack', id: 7 })).toBe(true);
    expect(isAckMessage({ type: 'ack' })).toBe(false);

    const typed: WorkletMessage = { type: 'sync', id: 9 };
    expect(isSyncMessage(typed)).toBe(true);

    const queue = new MessageQueue();
    queue.push(sync, 0);
    queue.push({ type: 'sync', id: 8, frame: 0 }, 0);
    expect(queue.length).toBe(0);
    expect(queue.drain(0, 128)).toEqual([]);

    queue.push({ type: 'noteOn', note: 60, velocity: 100, frame: 0 }, 0);
    queue.push(sync, 0);
    const due = queue.drain(0, 128);
    expect(due).toHaveLength(1);
    expect(due[0].message.type).toBe('noteOn');
  });

  it('recognises voice-count reports and keeps them out of the kernel queue', () => {
    const voices: VoicesMessage = { type: 'voices', count: 3 };
    expect(isVoicesMessage(voices)).toBe(true);
    expect(isVoicesMessage({ type: 'voices', count: 0 })).toBe(true);
    expect(isVoicesMessage({ type: 'voices' })).toBe(false);
    expect(isVoicesMessage({ type: 'voices', count: -1 })).toBe(false);
    expect(isVoicesMessage({ type: 'voices', count: 1.5 })).toBe(false);
    expect(isVoicesMessage({ type: 'ack', id: 1 })).toBe(false);
    expect(isVoicesMessage(null)).toBe(false);

    const queue = new MessageQueue();
    queue.push({ type: 'voices', count: 2, frame: 0 }, 0);
    queue.push({ type: 'voices', count: 3 });
    expect(queue.length).toBe(0);
    expect(queue.drain(0, 128)).toEqual([]);

    queue.push({ type: 'noteOn', note: 60, velocity: 100, frame: 0 }, 0);
    const due = queue.drain(0, 128);
    expect(due).toHaveLength(1);
    expect(due[0].message.type).toBe('noteOn');
  });

  it('accepts kit, sampleLoad and samplePlay messages and sorts them by frame', () => {
    const queue = new MessageQueue();
    const kit: WorkletMessage = {
      type: 'kit',
      kit: {
        on: true,
        id: 'beat',
        pads: [
          { index: 0, label: 'Kick', kind: 'sample', sampleId: 'p00', gain: 1 },
        ],
      },
      frame: 30,
    };
    queue.push({ type: 'samplePlay', id: 'p00', velocity: 100, frame: 20 });
    queue.push({
      type: 'sampleLoad',
      id: 'p00',
      pcm: new Float32Array([0.5, -0.5]),
      sampleRate: 44100,
      frame: 10,
    });
    queue.push(kit);

    const due = queue.drain(0, 128);
    expect(due.map((item) => item.frame)).toEqual([10, 20, 30]);
    expect(due.map((item) => item.message.type)).toEqual([
      'sampleLoad',
      'samplePlay',
      'kit',
    ]);
    expect(queue.length).toBe(0);
  });

  it('drains sampleLoad then samplePlay in insertion order at the same frame', () => {
    const queue = new MessageQueue();
    queue.push({
      type: 'sampleLoad',
      id: 'p00',
      pcm: new Float32Array([0.25, -0.25]),
      sampleRate: 48000,
      frame: 0,
    });
    queue.push({ type: 'samplePlay', id: 'p00', velocity: 127, frame: 0 });
    queue.push({ type: 'kit', kit: null, frame: 0 });

    const due = queue.drain(0, 128);
    expect(due.map((item) => item.message.type)).toEqual([
      'sampleLoad',
      'samplePlay',
      'kit',
    ]);
    expect(queue.length).toBe(0);
  });

  it('keeps a transferred sample buffer and the following messages intact', () => {
    const sender = new Float32Array([0.5, -0.25, 0.125]);
    const message: WorkletMessage = {
      type: 'sampleLoad',
      id: 'p00',
      pcm: sender,
      sampleRate: 44100,
      frame: 0,
    };
    const received = structuredClone(message, {
      transfer: [sender.buffer as ArrayBuffer],
    });
    expect(sender.byteLength).toBe(0);

    const queue = new MessageQueue();
    queue.push(received);
    queue.push({ type: 'samplePlay', id: 'p00', velocity: 127, frame: 0 });
    queue.push({ type: 'sync', id: 21 });
    expect(syncReply({ type: 'sync', id: 21 })).toEqual({ type: 'ack', id: 21 });
    queue.push({ type: 'kit', kit: null, frame: 0 });

    const due = queue.drain(0, 128);
    expect(due.map((item) => item.message.type)).toEqual([
      'sampleLoad',
      'samplePlay',
      'kit',
    ]);
    const load = due[0].message;
    expect(load.type).toBe('sampleLoad');
    if (load.type === 'sampleLoad') {
      expect(Array.from(load.pcm)).toEqual([0.5, -0.25, 0.125]);
    }
    expect(queue.length).toBe(0);
  });

  it('treats a missing frame as the given now frame', () => {
    const queue = new MessageQueue();
    queue.push({ type: 'noteOn', note: 60, velocity: 100 }, 1024);

    const due = queue.drain(1024, 1152);
    expect(due).toHaveLength(1);
    expect(due[0].frame).toBe(1024);
  });
});
