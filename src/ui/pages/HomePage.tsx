// HOME page of the LCD: preset name, 1-based algorithm number, voice count,
// master level and the dirty marker. English labels only.

import type { StoreState } from '../../state/store.ts';

export interface HomePageProps {
  state: StoreState;
  /** Active voices; defaults to 0 when the caller has no engine yet. */
  voiceCount?: number;
}

export function HomePage({ state, voiceCount = 0 }: HomePageProps) {
  const algorithmNumber = state.edit.algorithm + 1;
  const masterPercent = Math.round(state.settings.masterLevel * 100);
  return (
    <section
      className="fm1-page fm1-home"
      data-page="HOME"
      data-dirty={state.dirty ? 'true' : 'false'}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">HOME</h2>
        {state.dirty && <span className="fm1-dirty">EDITED</span>}
      </header>
      <div className="fm1-field">
        <span className="fm1-label">Preset</span>
        <span className="fm1-value" data-field="name">
          {state.edit.name}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Algorithm</span>
        <span className="fm1-value" data-field="algorithm">
          {algorithmNumber}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Voices</span>
        <span className="fm1-value" data-field="voices">
          {voiceCount}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Master</span>
        <span className="fm1-value" data-field="master">
          {masterPercent}%
        </span>
      </div>
    </section>
  );
}
