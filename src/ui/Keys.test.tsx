import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Device } from './Device.tsx';
import { Keys } from './Keys.tsx';
import type { KeysKit, KeysProps } from './Keys.tsx';
import {
  DRUM_KITS,
  KIT_PAD_BASE_NOTE,
  KIT_PAD_COUNT,
} from '../engine/drums.ts';
import type { StoreState } from '../state/store.ts';
import { createInitialState, reduce } from '../state/store.ts';

const noop = (): void => {};

function kit(overrides: Partial<KeysKit> = {}): KeysKit {
  return {
    on: true,
    activeKitId: DRUM_KITS[0].id,
    padIndex: 0,
    overrides: [],
    ...overrides,
  };
}

function render(kitLayer?: KeysKit): string {
  const props: KeysProps = {
    onNoteOn: noop,
    onNoteOff: noop,
    octave: 4,
    kit: kitLayer,
  };
  return renderToStaticMarkup(<Keys {...props} />);
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe('Keys pad layer', () => {
  it('renders 16 pads with the active kit labels and data-pad/data-note in kit mode', () => {
    const html = render(kit());
    expect(html).toContain('class="fm1-pad-grid"');
    // The grid plus 16 pads share the fm1-pad class prefix.
    expect(count(html, 'class="fm1-pad')).toBe(KIT_PAD_COUNT + 1);
    expect(count(html, 'data-pad="')).toBe(KIT_PAD_COUNT);
    // Pad 0 is the selected pad by default.
    expect(count(html, 'fm1-pad--selected')).toBe(1);
    for (const pad of DRUM_KITS[0].pads) {
      expect(html).toContain(`data-pad="${pad.index}"`);
      expect(html).toContain(`data-note="${KIT_PAD_BASE_NOTE + pad.index}"`);
      expect(html).toContain(`aria-label="Pad ${pad.index + 1} ${pad.label}"`);
      expect(html).toContain(`>${pad.label}</button>`);
    }
    // Pad notes are exactly 53..68.
    expect(html).toContain(`data-note="${KIT_PAD_BASE_NOTE}"`);
    expect(html).toContain(
      `data-note="${KIT_PAD_BASE_NOTE + KIT_PAD_COUNT - 1}"`,
    );
    // The piano key row is gone: no C4 key and no black-key layout.
    expect(html).not.toContain('aria-label="C4"');
    expect(html).not.toContain('fm1-key--black');
  });

  it('labels an overridden pad with the assigned recording name', () => {
    const html = render(
      kit({
        padIndex: 2,
        overrides: [
          {
            kitId: DRUM_KITS[0].id,
            padIndex: 2,
            recordingId: 'rec-1',
            gain: 1,
          },
          // Overrides for another kit are ignored.
          {
            kitId: DRUM_KITS[1].id,
            padIndex: 3,
            recordingId: 'rec-2',
            gain: 1,
          },
        ],
        recordingNames: { 'rec-1': 'My Snare', 'rec-2': 'Other Kit' },
      }),
    );
    expect(html).toContain('aria-label="Pad 3 My Snare"');
    expect(html).toContain('>My Snare</button>');
    expect(html).toContain('aria-label="Pad 4 Snare 2"');
    expect(html).not.toContain('Other Kit');
    expect(html).toContain('data-pad="2" data-note="55"');
    expect(html).toContain('data-pad-selected="true"');
  });

  it('renders 27 piano keys when kit mode is off', () => {
    const html = render(kit({ on: false }));
    expect(html).toContain('class="fm1-key-row"');
    expect(count(html, 'data-note="')).toBe(27);
    expect(html).toContain('aria-label="C4"');
    expect(html).toContain('data-note="53"');
    expect(html).toContain('data-note="79"');
    expect(html).not.toContain('fm1-pad-grid');
    expect(html).not.toContain('data-pad=');
  });

  it('renders 27 piano keys when no kit layer is passed', () => {
    const html = render();
    expect(count(html, 'data-note="')).toBe(27);
    expect(html).not.toContain('data-pad=');
  });
});

describe('Device kit forwarding', () => {
  it('passes the store kit state to the key row as the pad layer', () => {
    const off = createInitialState();
    let kitState: StoreState = reduce(off, { type: 'setKitOn', on: true });
    kitState = reduce(kitState, { type: 'selectPad', padIndex: 5 });
    kitState = reduce(kitState, { type: 'selectKit', kitId: 'beat' });
    const html = renderToStaticMarkup(
      <Device
        state={kitState}
        dispatch={noop}
        voiceCount={0}
        onNoteOn={noop}
        onNoteOff={noop}
        octave={4}
        onOctaveShift={noop}
      />,
    );
    expect(count(html, 'data-pad="')).toBe(KIT_PAD_COUNT);
    const beat = DRUM_KITS.find((candidate) => candidate.id === 'beat');
    expect(beat).toBeDefined();
    const pad5 = beat?.pads[5];
    expect(pad5).toBeDefined();
    expect(html).toContain(`aria-label="Pad 6 ${pad5?.label}"`);
    expect(html).toContain('data-pad="5"');
    expect(html).toContain(`data-note="${KIT_PAD_BASE_NOTE + 5}"`);
    expect(html).toContain('class="fm1-pad fm1-pad--selected"');
  });
});
