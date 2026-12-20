// ARP page of the LCD: the seven pattern modes in device order, the octave
// range, gate percent, tempo and the swing toggle. English labels only.

import { ARP_MODES } from '../../engine/arp.ts';
import type { ArpMode } from '../../engine/types.ts';
import type { StoreState } from '../../state/store.ts';

/** Display names for the seven pattern modes (research Q3). */
export const ARP_MODE_NAMES: Record<ArpMode, string> = {
  up: 'up',
  down: 'down',
  upDown: 'up-down',
  downUp: 'down-up',
  random: 'random',
  played: 'played',
  off: 'off',
};

export interface ArpPageProps {
  state: StoreState;
}

export function ArpPage({ state }: ArpPageProps) {
  const arp = state.settings.arp;
  return (
    <section
      className="fm1-page fm1-arp"
      data-page="ARP"
      data-arp-mode={arp.mode}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">ARP</h2>
        <span className="fm1-badge" data-field="mode">
          {ARP_MODE_NAMES[arp.mode]}
        </span>
      </header>
      <ol className="fm1-op-list" data-mode-order={ARP_MODES.join(',')}>
        {ARP_MODES.map((mode, index) => (
          <li
            key={mode}
            className="fm1-field"
            data-mode-index={index}
            data-mode={mode}
            data-active={mode === arp.mode ? 'true' : 'false'}
          >
            <span className="fm1-label">{index + 1}</span>{' '}
            <span className="fm1-value">{ARP_MODE_NAMES[mode]}</span>
          </li>
        ))}
      </ol>
      <div className="fm1-field">
        <span className="fm1-label">Octave</span>
        <span className="fm1-value" data-field="octave">
          {arp.octave}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Gate</span>
        <span className="fm1-value" data-field="gate">
          {arp.gate}%
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Tempo</span>
        <span className="fm1-value" data-field="tempo">
          {arp.tempo}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Swing</span>
        <span className="fm1-value" data-field="swing">
          {arp.swing ? 'ON' : 'OFF'}
        </span>
      </div>
    </section>
  );
}
