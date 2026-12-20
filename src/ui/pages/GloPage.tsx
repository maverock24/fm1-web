// GLO page of the LCD: transpose, MIDI channel ('all' or 1..16), effect
// channel 1..16, pitch bend range 1..24 semitones and master level. English
// labels only; field names follow types.ts and store.ts.

import type { StoreState } from '../../state/store.ts';

export interface GloPageProps {
  state: StoreState;
}

export function GloPage({ state }: GloPageProps) {
  const { settings } = state;
  const midiChannel =
    settings.midiChannel === 'all' ? 'all' : String(settings.midiChannel);
  const masterPercent = Math.round(settings.masterLevel * 100);
  return (
    <section className="fm1-page fm1-glo" data-page="GLO">
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">GLO</h2>
      </header>
      <div className="fm1-field">
        <span className="fm1-label">Transpose</span>
        <span className="fm1-value" data-field="transpose">
          {state.edit.transpose}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">MIDI Chn</span>
        <span className="fm1-value" data-field="midiChannel">
          {midiChannel}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">FX Chn</span>
        <span className="fm1-value" data-field="effectChannel">
          {settings.effectChannel}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Bend Range</span>
        <span className="fm1-value" data-field="pitchBendRange">
          {settings.pitchBendRange}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Master</span>
        <span className="fm1-value" data-field="masterLevel">
          {masterPercent}%
        </span>
      </div>
    </section>
  );
}
