// LFO page of the LCD: speed, delay, pitch and amplitude modulation depth,
// the waveform name for index 0..5, and the sync/keySync flags. English
// labels only; field names follow types.ts.

import type { StoreState } from '../../state/store.ts';

/** LFO waveform names for indices 0..5 (research Q1, engine/lfo.ts). */
export const LFO_WAVEFORMS: readonly string[] = [
  'triangle',
  'saw down',
  'saw up',
  'square',
  'sine',
  'sample and hold',
];

export interface LfoPageProps {
  state: StoreState;
}

export function LfoPage({ state }: LfoPageProps) {
  const lfo = state.edit.lfo;
  const waveformName = LFO_WAVEFORMS[lfo.waveform] ?? 'triangle';
  return (
    <section
      className="fm1-page fm1-lfo"
      data-page="LFO"
      data-waveform-index={lfo.waveform}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">LFO</h2>
      </header>
      <div className="fm1-field">
        <span className="fm1-label">Speed</span>
        <span className="fm1-value" data-field="speed">
          {lfo.speed}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Delay</span>
        <span className="fm1-value" data-field="delay">
          {lfo.delay}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">PMD</span>
        <span className="fm1-value" data-field="pmd">
          {lfo.pmd}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">AMD</span>
        <span className="fm1-value" data-field="amd">
          {lfo.amd}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Waveform</span>
        <span className="fm1-value" data-field="waveform">
          {waveformName}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Sync</span>
        <span className="fm1-value" data-field="sync">
          {lfo.sync ? 'ON' : 'OFF'}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Key Sync</span>
        <span className="fm1-value" data-field="keySync">
          {lfo.keySync ? 'ON' : 'OFF'}
        </span>
      </div>
    </section>
  );
}
