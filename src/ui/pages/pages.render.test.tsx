import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Lcd } from '../Lcd.tsx';
import type { PageId, StoreState } from '../../state/store.ts';
import { createInitialState } from '../../state/store.ts';
import type { OperatorPatch } from '../../engine/types.ts';

function stubState(
  page: PageId,
  edit: Partial<StoreState['edit']> = {},
  extra: Partial<StoreState> = {},
): StoreState {
  const base = createInitialState();
  return {
    ...base,
    ...extra,
    page,
    edit: { ...base.edit, ...edit },
  };
}

function withOperation(
  operators: StoreState['edit']['operators'],
  index: number,
  patch: Partial<OperatorPatch>,
): StoreState['edit']['operators'] {
  return operators.map((op, i) =>
    i === index ? { ...op, ...patch } : op,
  ) as StoreState['edit']['operators'];
}

describe('Lcd HOME page', () => {
  it('shows the preset name, 1-based algorithm, voice count, master and dirty marker', () => {
    const state = stubState(
      'HOME',
      { name: 'SCRATCH', algorithm: 5, feedback: 3 },
      { dirty: true },
    );
    const html = renderToStaticMarkup(
      <Lcd page="HOME" state={state} voiceCount={12} />,
    );
    expect(html).toContain('class="fm1-lcd"');
    expect(html).toContain('data-page="HOME"');
    expect(html).toContain('data-dirty="true"');
    expect(html).toContain('>SCRATCH<');
    expect(html).toContain('data-field="algorithm">6<');
    expect(html).toContain('data-field="voices">12<');
    expect(html).toContain('data-field="master">40%<');
    expect(html).toContain('EDITED');
  });

  it('defaults voice count to 0 and hides the dirty marker when clean', () => {
    const state = stubState('HOME', { name: 'INIT VOICE' });
    const html = renderToStaticMarkup(<Lcd page="HOME" state={state} />);
    expect(html).toContain('data-dirty="false"');
    expect(html).toContain('data-field="voices">0<');
    expect(html).not.toContain('EDITED');
  });
});

describe('Lcd ALGORITHM page', () => {
  it('draws algorithm 6 (index 5) routing: carriers OP1, OP3, OP5, feedback OP6', () => {
    const base = createInitialState();
    const state = stubState(
      'ALGORITHM',
      {
        algorithm: 5,
        feedback: 3,
        operators: withOperation(base.edit.operators, 0, {
          mode: 'fixed',
          coarse: 2,
          fine: 0,
        }),
      },
    );
    const html = renderToStaticMarkup(
      <Lcd page="ALGORITHM" state={state} />,
    );
    expect(html).toContain('data-page="ALGORITHM"');
    expect(html).toContain('Algorithm: 6');
    expect(html).toContain('Feedback: 3');
    // Pin literal 1-based operator numbers for algorithm index 5:
    // carriers are columns 1, 3, 5 (OP5, OP3, OP1); feedback is column 0 (OP6).
    expect(html).toContain(
      'data-operator="1" data-role="carrier" data-feedback="no"',
    );
    expect(html).toContain(
      'data-operator="3" data-role="carrier" data-feedback="no"',
    );
    expect(html).toContain(
      'data-operator="5" data-role="carrier" data-feedback="no"',
    );
    expect(html).toContain(
      'data-operator="6" data-role="modulator" data-feedback="yes"',
    );
    expect(html).toContain(
      'data-operator="2" data-role="modulator" data-feedback="no"',
    );
    expect(html).toContain(
      'data-operator="4" data-role="modulator" data-feedback="no"',
    );
    // Column 0 (OP6) is fixed at 10^2 = 100 Hz; the other ops default to ratio 1.00x.
    expect(html).toContain('>100.0 Hz<');
    expect(html).toContain('>1.00x<');
    expect(html).toContain('>FB<');
  });

  it('draws algorithm 1 (index 0) routing: carriers OP1, OP3, feedback OP6', () => {
    const state = stubState('ALGORITHM', { algorithm: 0, feedback: 0 });
    const html = renderToStaticMarkup(
      <Lcd page="ALGORITHM" state={state} />,
    );
    expect(html).toContain('Algorithm: 1');
    expect(html).toContain('Feedback: 0');
    expect(html).toContain(
      'data-operator="1" data-role="carrier" data-feedback="no"',
    );
    expect(html).toContain(
      'data-operator="3" data-role="carrier" data-feedback="no"',
    );
    expect(html).toContain(
      'data-operator="2" data-role="modulator" data-feedback="no"',
    );
    expect(html).toContain(
      'data-operator="6" data-role="modulator" data-feedback="yes"',
    );
  });
});

describe('Lcd placeholder pages', () => {
  const placeholderPages: PageId[] = [
    'ENV',
    'LFO',
    'FX',
    'GLO',
    'ARP',
    'SEQ',
    'PRESETS',
  ];

  for (const page of placeholderPages) {
    it(`renders the ${page} placeholder section`, () => {
      const state = stubState(page);
      const html = renderToStaticMarkup(<Lcd page={page} state={state} />);
      expect(html).toContain(`data-page="${page}"`);
      expect(html).toMatch(
        new RegExp(`<section[^>]*data-page="${page}"[^>]*>`),
      );
      expect(html).toContain(`<h2 class="fm1-page-title">${page}</h2>`);
    });
  }
});
