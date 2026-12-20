// KIT page of the LCD: kit on/off state, the active kit name and kind, the
// six drum kits with the active one marked, and the 16 pads of the active
// kit in a 4x4 grid with the selected pad highlighted and a MIC marker on
// any pad assigned a recorded sample. English labels only.

import { DRUM_KITS } from '../../engine/drums.ts';
import type { StoreState } from '../../state/store.ts';

export interface KitPageProps {
  state: StoreState;
  /** Recording ids whose PCM is not loaded, so the pad falls back to the kit. */
  missingRecordings?: ReadonlySet<string>;
  /** Select a drum kit when its row is tapped. */
  onSelectKit?: (kitId: string) => void;
  /** Select a pad when its cell is tapped. */
  onSelectPad?: (padIndex: number) => void;
  /** Toggle kit mode on or off. */
  onToggleKit?: () => void;
}

const EMPTY_MISSING: ReadonlySet<string> = new Set();

const PAD_GRID_STYLE = {
  display: 'grid',
  gridTemplateColumns: 'repeat(4, 1fr)',
  gap: '2px',
  flex: '0 0 auto',
  minHeight: 0,
  overflowY: 'auto',
  margin: 0,
  padding: 0,
  listStyle: 'none',
} as const;

export function KitPage({
  state,
  missingRecordings = EMPTY_MISSING,
  onSelectKit,
  onSelectPad,
  onToggleKit,
}: KitPageProps) {
  const kit =
    DRUM_KITS.find((candidate) => candidate.id === state.kit.activeKitId) ??
    DRUM_KITS[0];
  const recordingsById = new Map(
    state.recordings.map((recording) => [recording.id, recording] as const),
  );
  const overridesByPad = new Map(
    state.kit.overrides
      .filter((override) => override.kitId === kit.id)
      .map((override) => [override.padIndex, override] as const),
  );
  const selectedPad = state.kit.padIndex;
  return (
    <section
      className="fm1-page fm1-kit"
      data-page="KIT"
      data-kit={kit.id}
      data-kit-on={state.kit.on ? 'true' : 'false'}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">KIT</h2>
        <button
          type="button"
          className="fm1-kit-toggle"
          data-action="kit-toggle"
          aria-label="Toggle kit mode"
          aria-pressed={state.kit.on}
          onClick={() => onToggleKit?.()}
        >
          {state.kit.on ? 'KIT ON' : 'KIT OFF'}
        </button>
        <span className="fm1-badge" data-field="kitOn">
          {state.kit.on ? 'ON' : 'OFF'}
        </span>
      </header>
      <div className="fm1-field">
        <span className="fm1-label">Kit</span>
        <span className="fm1-value" data-field="kit">
          {kit.label}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Kind</span>
        <span className="fm1-value" data-field="kitKind">
          {kit.kind === 'fm' ? 'FM' : 'Sampled'}
        </span>
      </div>
      <ol className="fm1-op-list" data-kit-count={DRUM_KITS.length}>
        {DRUM_KITS.map((candidate) => {
          const active = candidate.id === kit.id;
          return (
            <li key={candidate.id} className="fm1-field">
              <button
                type="button"
                className="fm1-kit-row"
                data-kit-entry={candidate.id}
                data-active={active ? 'true' : 'false'}
                onClick={() => onSelectKit?.(candidate.id)}
              >
                <span className="fm1-label">
                  {candidate.kind === 'fm' ? 'FM' : 'SMP'}
                </span>{' '}
                <span className="fm1-value">{candidate.label}</span>
                {active ? (
                  <>
                    {' '}
                    <span className="fm1-badge" data-marker="active">
                      *
                    </span>
                  </>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
      <ol className="fm1-kit-pads" style={PAD_GRID_STYLE}>
        {kit.pads.map((pad) => {
          const override = overridesByPad.get(pad.index);
          const recording =
            override === undefined
              ? undefined
              : recordingsById.get(override.recordingId);
          const missingPcm =
            override !== undefined &&
            recording !== undefined &&
            missingRecordings.has(override.recordingId);
          const hasMic =
            override !== undefined && recording !== undefined && !missingPcm;
          const selected = pad.index === selectedPad;
          const source = hasMic ? 'mic' : pad.kind;
          return (
            <li key={pad.index} className="fm1-field">
              <button
                type="button"
                className="fm1-kit-pad"
                data-pad={pad.index}
                data-pad-index={pad.index}
                data-pad-selected={selected ? 'true' : 'false'}
                data-source={source}
                onClick={() => onSelectPad?.(pad.index)}
              >
                <span className="fm1-label">{pad.index + 1}</span>
                <span className="fm1-value">{pad.label}</span>
                {missingPcm ? (
                  <span className="fm1-badge" data-marker="missing-pcm">
                    NO PCM
                  </span>
                ) : hasMic ? (
                  <span className="fm1-badge" data-marker="mic">
                    MIC
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
