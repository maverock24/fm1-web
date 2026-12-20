// Microphone panel: sits beside the device like MidiPanel. Records one short
// take through captureSample() from a user gesture, reports the trimmed PCM
// through onRecorded({ pcm, sampleRate }), and offers "Assign to pad N" through
// onAssign(padIndex). Browsers without getUserMedia see an honest unsupported
// message and no dead button. MicPanel owns the capture state machine;
// MicPanelView is a pure render of explicit props for static-markup tests.

import { useCallback, useEffect, useRef, useState } from 'react';
import { captureSample, micErrorMessage, micSupport } from '../audio/mic.ts';
import type {
  AudioContextCtorLike,
  CaptureHandle,
  MicNavigatorLike,
} from '../audio/mic.ts';

export type MicPanelStatus =
  | 'idle'
  | 'recording'
  | 'decoding'
  | 'ready'
  | 'error'
  | 'unsupported';

export interface MicTakeInfo {
  readonly name: string;
  readonly durationMs: number;
}

/** One captured take as handed to storage by onRecorded. */
export interface MicRecordedTake {
  readonly pcm: Float32Array;
  readonly sampleRate: number;
}

export interface MicPanelViewProps {
  support: boolean;
  status: MicPanelStatus;
  message: string;
  take: MicTakeInfo | null;
  padIndex: number;
  persistent: boolean;
  /** Pad the last take was assigned to, or null before any assignment. */
  assignedPad?: number | null;
  onRecord(): void;
  onStop(): void;
  onAssign(): void;
}

export interface MicPanelProps {
  /** Support override for tests and static markup; defaults to micSupport(). */
  support?: boolean;
  /** Zero-based pad the Assign button targets. */
  padIndex: number;
  /** False when takes live only in memory for the session. */
  persistent?: boolean;
  onRecorded(take: MicRecordedTake): void;
  onAssign(padIndex: number): void;
  nav?: MicNavigatorLike;
  AudioCtx?: AudioContextCtorLike;
  maxSeconds?: number;
}

function formatDurationMs(durationMs: number): string {
  const seconds = Math.max(0, durationMs) / 1000;
  return `${seconds.toFixed(2)} s`;
}

function statusTextFor(
  status: MicPanelStatus,
  message: string,
): string {
  switch (status) {
    case 'recording':
      return 'Recording…';
    case 'decoding':
      return 'Processing take…';
    case 'ready':
      return 'Saved';
    case 'error':
      return message;
    case 'idle':
      return 'Ready to record';
    case 'unsupported':
      return 'Microphone recording is not supported in this browser';
  }
}

export function MicPanelView({
  support,
  status,
  message,
  take,
  padIndex,
  persistent,
  assignedPad = null,
  onRecord,
  onStop,
  onAssign,
}: MicPanelViewProps) {
  if (!support || status === 'unsupported') {
    return (
      <section
        className="fm1-mic"
        data-mic="unsupported"
        aria-label="Microphone recording"
      >
        <p
          className="fm1-mic-unsupported"
          data-mic-unsupported="true"
          data-testid="mic-unsupported"
        >
          Microphone recording is not supported in this browser
        </p>
      </section>
    );
  }

  const recording = status === 'recording';
  const decoding = status === 'decoding';
  const ready = status === 'ready';
  const isError = status === 'error';
  const canRecord = status === 'idle' || isError;
  const statusText = statusTextFor(status, message);
  return (
    <section
      className="fm1-mic"
      data-mic={status}
      aria-label="Microphone recording"
    >
      <button
        type="button"
        className="fm1-mic-record"
        data-testid="mic-record"
        onClick={onRecord}
        disabled={!canRecord}
      >
        Record sample
      </button>
      <button
        type="button"
        className="fm1-mic-stop"
        data-testid="mic-stop"
        onClick={onStop}
        disabled={!recording}
      >
        Stop recording
      </button>
      <p
        className={
          isError ? 'fm1-mic-status fm1-mic-error' : 'fm1-mic-status'
        }
        data-mic-status={status}
        data-testid="mic-status"
        data-mic-error={isError ? 'true' : undefined}
        data-mic-saved={ready ? 'true' : undefined}
        role={isError ? 'alert' : 'status'}
      >
        {statusText}
      </p>
      {ready && take !== null && (
        <p
          className="fm1-mic-take"
          data-mic-take={take.name}
          data-testid="mic-take"
        >
          {take.name} ({formatDurationMs(take.durationMs)})
        </p>
      )}
      {ready && take !== null && (
        <button
          type="button"
          className="fm1-mic-assign"
          data-testid="mic-assign"
          onClick={onAssign}
          disabled={decoding}
        >
          Assign to pad {padIndex + 1}
        </button>
      )}
      {assignedPad !== null && (
        <p
          className="fm1-mic-assigned"
          data-mic-assigned={assignedPad}
          data-testid="mic-assigned"
        >
          Assigned to pad {assignedPad + 1}
        </p>
      )}
      {!persistent && (
        <p
          className="fm1-mic-notice"
          data-mic-notice="memory"
          data-testid="mic-notice"
        >
          Recordings are kept in memory only and are not saved after reload.
        </p>
      )}
    </section>
  );
}

export function MicPanel({
  support,
  padIndex,
  persistent = true,
  onRecorded,
  onAssign,
  nav,
  AudioCtx,
  maxSeconds,
}: MicPanelProps) {
  const [supported] = useState<boolean>(() => support ?? micSupport(nav));
  const [status, setStatus] = useState<MicPanelStatus>('idle');
  const [message, setMessage] = useState('');
  const [take, setTake] = useState<MicTakeInfo | null>(null);
  const [assignedPad, setAssignedPad] = useState<number | null>(null);
  const handleRef = useRef<CaptureHandle | null>(null);
  const mountedRef = useRef(true);
  const takeCountRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const active = handleRef.current;
      handleRef.current = null;
      active?.stop();
    };
  }, []);

  const handleRecord = useCallback((): void => {
    if (status === 'recording' || status === 'decoding') return;
    setMessage('');
    setTake(null);
    setAssignedPad(null);
    setStatus('recording');
    const handle = captureSample({ nav, AudioCtx, maxSeconds });
    handleRef.current = handle;
    void handle.result
      .then((result) => {
        if (handleRef.current === handle) handleRef.current = null;
        if (!mountedRef.current) return;
        if (result.pcm.length === 0) {
          setStatus('error');
          setMessage('No sound was captured. Try again.');
          return;
        }
        const sampleRate = result.sampleRate > 0 ? result.sampleRate : 44100;
        takeCountRef.current += 1;
        const info: MicTakeInfo = {
          name: `Take ${takeCountRef.current}`,
          durationMs: Math.round((result.pcm.length / sampleRate) * 1000),
        };
        setTake(info);
        setStatus('ready');
        onRecorded({ pcm: result.pcm, sampleRate });
      })
      .catch((err: unknown) => {
        if (handleRef.current === handle) handleRef.current = null;
        if (!mountedRef.current) return;
        setStatus('error');
        setMessage(micErrorMessage(err));
      });
  }, [status, nav, AudioCtx, maxSeconds, onRecorded]);

  const handleStop = useCallback((): void => {
    if (status !== 'recording') return;
    setStatus('decoding');
    handleRef.current?.stop();
  }, [status]);

  const handleAssign = useCallback((): void => {
    if (status !== 'ready' || take === null) return;
    setAssignedPad(padIndex);
    onAssign(padIndex);
  }, [status, take, padIndex, onAssign]);

  return (
    <MicPanelView
      support={supported}
      status={supported ? status : 'unsupported'}
      message={message}
      take={take}
      padIndex={padIndex}
      persistent={persistent}
      assignedPad={assignedPad}
      onRecord={handleRecord}
      onStop={handleStop}
      onAssign={handleAssign}
    />
  );
}
