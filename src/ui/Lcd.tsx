// The 240x240 LCD frame and page router. Pure React with no DOM access, so
// it renders to static markup in Node tests.

import type { PageId, StoreState } from '../state/store.ts';
import { AlgorithmPage } from './pages/AlgorithmPage.tsx';
import { ArpPage } from './pages/ArpPage.tsx';
import { EnvPage } from './pages/EnvPage.tsx';
import { FxPage } from './pages/FxPage.tsx';
import { GloPage } from './pages/GloPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { KitPage } from './pages/KitPage.tsx';
import { LfoPage } from './pages/LfoPage.tsx';
import { PresetsPage } from './pages/PresetsPage.tsx';
import { SeqPage } from './pages/SeqPage.tsx';

export interface LcdProps {
  page: PageId;
  state: StoreState;
  /** Active voice count shown on HOME; defaults to 0. */
  voiceCount?: number;
  /** Last MIDI note name shown on HOME; defaults to '--'. */
  lastNote?: string;
  /** Recording ids whose PCM is not loaded, shown as fallback on KIT. */
  missingRecordings?: ReadonlySet<string>;
}

function renderPage(
  page: PageId,
  state: StoreState,
  voiceCount: number,
  lastNote: string,
  missingRecordings?: ReadonlySet<string>,
) {
  switch (page) {
    case 'HOME':
      return (
        <HomePage state={state} voiceCount={voiceCount} lastNote={lastNote} />
      );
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
      return <ArpPage state={state} />;
    case 'KIT':
      return (
        <KitPage state={state} missingRecordings={missingRecordings} />
      );
    case 'SEQ':
      return <SeqPage state={state} />;
    case 'PRESETS':
      return <PresetsPage state={state} />;
  }
}

export function Lcd({
  page,
  state,
  voiceCount = 0,
  lastNote = '--',
  missingRecordings,
}: LcdProps) {
  return (
    <div className="fm1-lcd" data-page={page}>
      <div className="fm1-lcd-scroll">
        {renderPage(page, state, voiceCount, lastNote, missingRecordings)}
      </div>
    </div>
  );
}
