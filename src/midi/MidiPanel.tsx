// MIDI input panel: an "Enable MIDI input" button on browsers that expose
// navigator.requestMIDIAccess, the connected input names once access is
// granted, and an honest unsupported message with no dead button when the
// API is absent (Safari). No sysex is ever requested; enableMidi() calls
// navigator.requestMIDIAccess() with zero arguments.

import { useCallback, useState } from 'react';
import { enableMidi, midiSupport } from './midi.ts';
import type { MidiMessageHandler, MidiStatus } from './midi.ts';

export interface MidiPanelProps {
  /** Called with the raw bytes of every incoming MIDI message. */
  onMessage: MidiMessageHandler;
  /** Navigator override for tests; defaults to the global navigator. */
  nav?: unknown;
}

function globalNavigator(): unknown {
  return typeof navigator === 'undefined' ? null : navigator;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function MidiPanel({ onMessage, nav }: MidiPanelProps) {
  const [navigatorLike] = useState<unknown>(() =>
    nav === undefined ? globalNavigator() : nav,
  );
  const [supported] = useState<boolean>(() => midiSupport(navigatorLike));
  const [status, setStatus] = useState<MidiStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const handleEnable = useCallback((): void => {
    setBusy(true);
    void enableMidi(navigatorLike, onMessage, (next) => {
      setStatus(next);
      setBusy(false);
    })
      .then((next) => {
        setStatus(next);
        setBusy(false);
      })
      .catch((err: unknown) => {
        setBusy(false);
        setStatus({
          supported: true,
          state: 'error',
          inputs: [],
          error: errorText(err),
        });
      });
  }, [navigatorLike, onMessage]);

  if (!supported) {
    return (
      <section
        className="fm1-midi"
        data-midi="unsupported"
        aria-label="MIDI input"
      >
        <p className="fm1-midi-unsupported" data-midi-unsupported="true">
          MIDI input is not supported in this browser
        </p>
      </section>
    );
  }

  const enabled = status !== null && status.state === 'enabled';
  const panelState = status === null ? 'available' : status.state;
  const inputs = status?.inputs ?? [];
  const error = status?.error;
  return (
    <section
      className="fm1-midi"
      data-midi={panelState}
      aria-label="MIDI input"
    >
      {!enabled && (
        <button
          type="button"
          className="fm1-midi-enable"
          data-testid="midi-enable"
          onClick={handleEnable}
          disabled={busy}
        >
          Enable MIDI input
        </button>
      )}
      {!enabled && error !== undefined && (
        <p className="fm1-midi-error" data-midi-error="true" role="alert">
          {error}
        </p>
      )}
      {enabled &&
        (inputs.length === 0 ? (
          <p className="fm1-midi-empty" data-midi-empty="true">
            No MIDI inputs found
          </p>
        ) : (
          <ul className="fm1-midi-inputs" data-midi-inputs="true">
            {inputs.map((name, index) => (
              <li
                className="fm1-midi-input"
                data-midi-input={name}
                key={`${name}-${index}`}
              >
                {name}
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}
