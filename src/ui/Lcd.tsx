// The 240x240 LCD frame and page router. Pure React with no DOM access, so
// it renders to static markup in Node tests. Later slices replace the
// placeholder pages with real page components.

import type { PageId, StoreState } from '../state/store.ts';
import { AlgorithmPage } from './pages/AlgorithmPage.tsx';
import { EnvPage } from './pages/EnvPage.tsx';
import { FxPage } from './pages/FxPage.tsx';
import { GloPage } from './pages/GloPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LfoPage } from './pages/LfoPage.tsx';

/** Pages still waiting for their own slice. */
type PlaceholderPageId = Exclude<
  PageId,
  'HOME' | 'ALGORITHM' | 'ENV' | 'LFO' | 'FX' | 'GLO'
>;

export interface LcdProps {
  page: PageId;
  state: StoreState;
  /** Called when the page changes (wired to keys in S17). */
  onPage?: (p: PageId) => void;
  /** Active voice count shown on HOME; defaults to 0. */
  voiceCount?: number;
}

function Placeholder({ page }: { page: PlaceholderPageId }) {
  return (
    <section
      className="fm1-page fm1-placeholder-page"
      data-page={page}
      data-placeholder="true"
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">{page}</h2>
      </header>
      <p className="fm1-placeholder">Not wired yet.</p>
    </section>
  );
}

function renderPage(
  page: PageId,
  state: StoreState,
  voiceCount: number,
) {
  switch (page) {
    case 'HOME':
      return <HomePage state={state} voiceCount={voiceCount} />;
    case 'ALGORITHM':
      return <AlgorithmPage state={state} />;
    case 'ENV':
      return <EnvPage state={state} />;
    case 'LFO':
      return <LfoPage state={state} />;
    case 'FX':
      return <FxPage state={state} />;
    case 'GLO':
      return <GloPage state={state} />;
    case 'ARP':
    case 'SEQ':
    case 'PRESETS':
      return <Placeholder page={page} />;
  }
}

export function Lcd({ page, state, voiceCount = 0 }: LcdProps) {
  return (
    <div className="fm1-lcd" data-page={page}>
      {renderPage(page, state, voiceCount)}
    </div>
  );
}
