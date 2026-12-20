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
  /** Select a preset slot from its row button on PRESETS. */
  onSelectSlot?: (slot: number) => void;
  /** Move by whole banks with the PRESETS page bank buttons. */
  onBank?: (delta: number) => void;
  /** Select a kit from its row button on KIT. */
  onSelectKit?: (kitId: string) => void;
  /** Select a pad from its cell button on KIT. */
  onSelectPad?: (padIndex: number) => void;
  /** Toggle kit mode from the KIT page button. */
  onToggleKit?: () => void;
}

export interface LcdSelectionCallbacks {
  onSelectSlot?: (slot: number) => void;
  onBank?: (delta: number) => void;
  onSelectKit?: (kitId: string) => void;
  onSelectPad?: (padIndex: number) => void;
  onToggleKit?: () => void;
}

function renderPage(
  page: PageId,
  state: StoreState,
  voiceCount: number,
  lastNote: string,
  missingRecordings: ReadonlySet<string> | undefined,
  selection: LcdSelectionCallbacks,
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
        <KitPage
          state={state}
          missingRecordings={missingRecordings}
          onSelectKit={selection.onSelectKit}
          onSelectPad={selection.onSelectPad}
          onToggleKit={selection.onToggleKit}
        />
      );
    case 'SEQ':
      return <SeqPage state={state} />;
    case 'PRESETS':
      return (
        <PresetsPage
          state={state}
          onSelectSlot={selection.onSelectSlot}
          onBank={selection.onBank}
        />
      );
  }
}

export function Lcd({
  page,
  state,
  voiceCount = 0,
  lastNote = '--',
  missingRecordings,
  onSelectSlot,
  onBank,
  onSelectKit,
  onSelectPad,
  onToggleKit,
}: LcdProps) {
  return (
    <div className="fm1-lcd" data-page={page}>
      <div className="fm1-lcd-scroll">
        {renderPage(page, state, voiceCount, lastNote, missingRecordings, {
          onSelectSlot,
          onBank,
          onSelectKit,
          onSelectPad,
          onToggleKit,
        })}
      </div>
    </div>
  );
}
