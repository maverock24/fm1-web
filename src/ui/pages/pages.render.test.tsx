import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Lcd } from '../Lcd.tsx';
import { FxPage } from './FxPage.tsx';
import type { PageId, StoreState } from '../../state/store.ts';
import { createInitialState } from '../../state/store.ts';
import type { EffectsPatch, OperatorPatch } from '../../engine/types.ts';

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

describe('Lcd ENV page', () => {
  it('shows the literal stored values of the selected operator and its KRS', () => {
    const base = createInitialState();
    const state = stubState(
      'ENV',
      {
        operators: withOperation(base.edit.operators, 0, {
          mode: 'fixed',
          coarse: 3,
          fine: 24,
          detune: -4,
          krs: 5,
          velSens: 3,
          keyScaling: 77,
          outputLevel: 12,
          r1: 41,
          r2: 32,
          r3: 23,
          r4: 14,
          l1: 91,
          l2: 82,
          l3: 73,
          l4: 64,
        }),
      },
      { selectedOperator: 0 },
    );
    const html = renderToStaticMarkup(<Lcd page="ENV" state={state} />);
    expect(html).toContain('data-page="ENV"');
    // selectedOperator 0 is column 0, which is OP6 in ALGORITHM_TABLE order.
    expect(html).toContain('data-operator="6"');
    expect(html).toContain('>OP6<');
    expect(html).toContain('data-field="r1">41<');
    expect(html).toContain('data-field="r2">32<');
    expect(html).toContain('data-field="r3">23<');
    expect(html).toContain('data-field="r4">14<');
    expect(html).toContain('data-field="l1">91<');
    expect(html).toContain('data-field="l2">82<');
    expect(html).toContain('data-field="l3">73<');
    expect(html).toContain('data-field="l4">64<');
    expect(html).toContain('data-field="krs">5<');
    expect(html).toContain('data-field="velSens">3<');
    expect(html).toContain('data-field="keyScaling">77<');
    expect(html).toContain('data-field="outputLevel">12<');
    expect(html).toContain('data-field="mode">fixed<');
    expect(html).toContain('data-field="coarse">3<');
    expect(html).toContain('data-field="fine">24<');
    expect(html).toContain('data-field="detune">-4<');
  });

  it('changes when the selected operator changes', () => {
    const base = createInitialState();
    const state = stubState(
      'ENV',
      {
        operators: withOperation(base.edit.operators, 0, {
          krs: 5,
          outputLevel: 12,
        }),
      },
      { selectedOperator: 0 },
    );
    const htmlOp6 = renderToStaticMarkup(<Lcd page="ENV" state={state} />);
    expect(htmlOp6).toContain('>OP6<');
    expect(htmlOp6).toContain('data-field="krs">5<');
    expect(htmlOp6).toContain('data-field="outputLevel">12<');

    const stateOp1 = stubState(
      'ENV',
      {
        operators: withOperation(base.edit.operators, 5, {
          krs: 2,
          outputLevel: 55,
        }),
      },
      { selectedOperator: 5 },
    );
    const htmlOp1 = renderToStaticMarkup(<Lcd page="ENV" state={stateOp1} />);
    expect(htmlOp1).not.toBe(htmlOp6);
    expect(htmlOp1).toContain('data-operator="1"');
    expect(htmlOp1).toContain('>OP1<');
    expect(htmlOp1).toContain('data-field="krs">2<');
    expect(htmlOp1).toContain('data-field="outputLevel">55<');
    expect(htmlOp1).not.toContain('>OP6<');
    expect(htmlOp1).not.toContain('data-field="krs">5<');
    expect(htmlOp1).not.toContain('data-field="outputLevel">12<');
  });
});

describe('Lcd LFO page', () => {
  it('shows speed, delay, PMD, AMD, the waveform name and the sync flags', () => {
    const state = stubState(
      'LFO',
      {
        lfo: {
          speed: 71,
          delay: 12,
          pmd: 34,
          amd: 56,
          waveform: 5,
          sync: false,
          keySync: true,
        },
      },
    );
    const html = renderToStaticMarkup(<Lcd page="LFO" state={state} />);
    expect(html).toContain('data-page="LFO"');
    expect(html).toContain('data-waveform-index="5"');
    expect(html).toContain('data-field="speed">71<');
    expect(html).toContain('data-field="delay">12<');
    expect(html).toContain('data-field="pmd">34<');
    expect(html).toContain('data-field="amd">56<');
    // Waveform index 5 is sample and hold.
    expect(html).toContain('data-field="waveform">sample and hold<');
    expect(html).toContain('data-field="sync">OFF<');
    expect(html).toContain('data-field="keySync">ON<');
  });

  it('names waveform index 1 as saw down', () => {
    const base = createInitialState();
    const state = stubState('LFO', {
      lfo: { ...base.edit.lfo, waveform: 1 },
    });
    const html = renderToStaticMarkup(<Lcd page="LFO" state={state} />);
    expect(html).toContain('data-waveform-index="1"');
    expect(html).toContain('data-field="waveform">saw down<');
  });
});

describe('Lcd GLO page', () => {
  it('shows transpose, channels, bend range and master level at their literal values', () => {
    const base = createInitialState();
    const state = stubState('GLO', { transpose: -5 }, {
      settings: {
        ...base.settings,
        midiChannel: 7,
        effectChannel: 11,
        pitchBendRange: 12,
        masterLevel: 0.75,
      },
    });
    const html = renderToStaticMarkup(<Lcd page="GLO" state={state} />);
    expect(html).toContain('data-page="GLO"');
    expect(html).toContain('data-field="transpose">-5<');
    expect(html).toContain('data-field="midiChannel">7<');
    expect(html).toContain('data-field="effectChannel">11<');
    expect(html).toContain('data-field="pitchBendRange">12<');
    expect(html).toContain('data-field="masterLevel">75%<');
  });

  it('shows MIDI channel all by default', () => {
    const state = stubState('GLO');
    const html = renderToStaticMarkup(<Lcd page="GLO" state={state} />);
    expect(html).toContain('data-field="midiChannel">all<');
    expect(html).toContain('data-field="transpose">0<');
  });
});

describe('Lcd FX page', () => {
  const effectNames = ['Filter', 'Reverb', 'Delay', 'Distortion', 'Chorus', 'Phaser'];

  function indexInOrder(html: string, needles: string[]): number[] {
    return needles.map((needle) => html.indexOf(needle));
  }

  it('lists the six effects in the fixed order with the default stored values', () => {
    const state = stubState('FX');
    const html = renderToStaticMarkup(<Lcd page="FX" state={state} />);
    expect(html).toContain('data-page="FX"');
    expect(html).toContain(
      'data-fx-order="filter,reverb,delay,distortion,chorus,phaser"',
    );
    const positions = indexInOrder(
      html,
      effectNames.map((name) => `>${name}<`),
    );
    for (const position of positions) expect(position).toBeGreaterThan(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    const effectPositions = indexInOrder(
      html,
      ['filter', 'reverb', 'delay', 'distortion', 'chorus', 'phaser'].map(
        (id) => `data-effect="${id}"`,
      ),
    );
    for (const position of effectPositions) {
      expect(position).toBeGreaterThan(-1);
    }
    expect(effectPositions).toEqual(
      [...effectPositions].sort((a, b) => a - b),
    );
    expect(html).toContain('data-effect="filter" data-on="false"');
    expect(html).toContain('data-field="filter.q">1<');
    expect(html).toContain('data-field="distortion.level">100<');
  });

  it('shows a literal effects patch value, on state and parameter names', () => {
    const state = stubState('FX', {}, {
      settings: { ...createInitialState().settings, effectChannel: 2 },
    });
    const effects: EffectsPatch = {
      filter: { on: true, type: 'hp', cutoff: 63, q: 4 },
      reverb: { on: true, type: 'plate', decay: 88, mix: 42 },
      delay: { on: false, decay: 5, rate: 7, mix: 9 },
      distortion: { on: true, gain: 20, tone: 30, level: 40 },
      chorus: { on: false, freq: 1, depth: 2, mix: 3 },
      phaser: { on: false, freq: 4, depth: 5, mix: 6 },
    };
    const html = renderToStaticMarkup(
      <FxPage state={state} effects={effects} />,
    );
    expect(html).toContain('data-effect-channel="2"');
    expect(html).toContain('data-effect="filter" data-on="true"');
    expect(html).toContain('data-effect="delay" data-on="false"');
    expect(html).toContain('data-field="filter.type">HP<');
    expect(html).toContain('data-field="filter.cutoff">63<');
    expect(html).toContain('data-field="reverb.type">Plate<');
    expect(html).toContain('data-field="reverb.mix">42<');
    expect(html).toContain('data-field="delay.rate">7<');
    expect(html).toContain('data-field="distortion.gain">20<');
    expect(html).toContain('data-field="chorus.depth">2<');
    expect(html).toContain('data-field="phaser.mix">6<');
  });
});

describe('Lcd placeholder pages', () => {
  const placeholderPages: PageId[] = ['ARP', 'SEQ', 'PRESETS'];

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
