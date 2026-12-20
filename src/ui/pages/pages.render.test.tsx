import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Lcd } from '../Lcd.tsx';
import { FxPage } from './FxPage.tsx';
import { wrapBank } from './PresetsPage.tsx';
import type { PageId, StoreState } from '../../state/store.ts';
import { createInitialState, PAGES } from '../../state/store.ts';
import type { EffectsPatch, OperatorPatch } from '../../engine/types.ts';
import { SEQ_STEPS } from '../../engine/seq.ts';
import { PRESETS } from '../../engine/presets/index.ts';
import { DRUM_KITS } from '../../engine/drums.ts';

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
    const effects: EffectsPatch = {
      filter: { on: true, type: 'hp', cutoff: 63, q: 4 },
      reverb: { on: true, type: 'plate', decay: 88, mix: 42 },
      delay: { on: false, decay: 5, rate: 7, mix: 9 },
      distortion: { on: true, gain: 20, tone: 30, level: 40 },
      chorus: { on: false, freq: 1, depth: 2, mix: 3 },
      phaser: { on: false, freq: 4, depth: 5, mix: 6 },
    };
    const state = stubState('FX', {}, {
      settings: { ...createInitialState().settings, effectChannel: 2 },
      effects,
    });
    const html = renderToStaticMarkup(<FxPage state={state} />);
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

describe('Lcd ARP page', () => {
  const modeNames = ['up', 'down', 'up-down', 'down-up', 'random', 'played', 'off'];

  it('shows the seven arp mode names in device order and highlights the active one', () => {
    const base = createInitialState();
    const state = stubState('ARP', {}, {
      settings: {
        ...base.settings,
        arp: { mode: 'upDown', octave: 3, gate: 75, tempo: 180, swing: true },
      },
    });
    const html = renderToStaticMarkup(<Lcd page="ARP" state={state} />);
    expect(html).toContain('data-page="ARP"');
    expect(html).toContain(
      'data-mode-order="up,down,upDown,downUp,random,played,off"',
    );
    const listStart = html.indexOf('data-mode-order=');
    const positions = modeNames.map((name) =>
      html.indexOf(`>${name}<`, listStart),
    );
    for (const position of positions) expect(position).toBeGreaterThan(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(html).toContain('data-mode="upDown" data-active="true"');
    expect(html).toContain('data-mode="off" data-active="false"');
    expect(html).toContain('data-field="mode">up-down<');
    expect(html).toContain('data-field="octave">3<');
    expect(html).toContain('data-field="gate">75%<');
    expect(html).toContain('data-field="tempo">180<');
    expect(html).toContain('data-field="swing">ON<');
  });

  it('shows the default arp settings with the mode off and swing off', () => {
    const state = stubState('ARP');
    const html = renderToStaticMarkup(<Lcd page="ARP" state={state} />);
    expect(html).toContain('data-mode="off" data-active="true"');
    expect(html).toContain('data-field="mode">off<');
    expect(html).toContain('data-field="octave">1<');
    expect(html).toContain('data-field="gate">50%<');
    expect(html).toContain('data-field="tempo">120<');
    expect(html).toContain('data-field="swing">OFF<');
  });
});

describe('Lcd SEQ page', () => {
  it('shows 16 step cells with literal note names, rests, cursor and play/rec indicators', () => {
    const base = createInitialState();
    const notes: readonly (number | null)[] = [
      60, null, 61, 69, 21,
    ];
    const state = stubState('SEQ', {}, {
      settings: {
        ...base.settings,
        seq: {
          bank: 1,
          banks: [
            base.settings.seq.banks[0],
            base.settings.seq.banks[1].map((step, index) =>
              index < notes.length
                ? { note: notes[index] ?? null, velocity: 100 }
                : step,
            ),
          ],
        },
      },
      transport: { playing: true, recording: true, cursor: 3, bank: 1 },
    });
    const html = renderToStaticMarkup(<Lcd page="SEQ" state={state} />);
    expect(html).toContain('data-page="SEQ"');
    expect(html).toContain('data-playing="true"');
    expect(html).toContain('data-recording="true"');
    const cells = html.split('data-step="').length - 1;
    expect(cells).toBe(SEQ_STEPS);
    // Bank 2 of 2 is the active bank; the switch indicator lists both banks.
    expect(html).toContain('data-field="bank">Bank 2/2<');
    expect(html).toContain('data-bank-switch="1" data-active="false"');
    expect(html).toContain('data-bank-switch="2" data-active="true"');
    // C4 = 60, C#4 = 61, A4 = 69, A0 = 21; step 2 is a rest. Cursor 3 is
    // step 4 (A4), so step 1 is not the cursor.
    expect(html).toContain('data-step="1" data-note="60" data-cursor="false"');
    expect(html).toContain('data-step="4" data-note="69" data-cursor="true"');
    expect(html).toContain('>C4<');
    expect(html).toContain('data-step="2" data-note="rest"');
    expect(html).toContain('>-<');
    expect(html).toContain('>C#4<');
    expect(html).toContain('>A4<');
    expect(html).toContain('>A0<');
    expect(html).toContain('data-field="cursor">4<');
    expect(html).toContain('data-field="play" data-on="true"');
    expect(html).toContain('data-field="rec" data-on="true"');
    expect(html).toContain('PLAY ON');
    expect(html).toContain('REC ON');
  });

  it('shows bank 1 with all rests by default', () => {
    const state = stubState('SEQ');
    const html = renderToStaticMarkup(<Lcd page="SEQ" state={state} />);
    expect(html).toContain('data-playing="false"');
    expect(html).toContain('data-recording="false"');
    expect(html).toContain('data-field="bank">Bank 1/2<');
    expect(html).toContain('data-bank-switch="1" data-active="true"');
    expect(html).toContain('data-step="1" data-note="rest" data-cursor="true"');
    expect(html).toContain('data-field="cursor">1<');
    expect(html.split('data-note="rest"').length - 1).toBe(SEQ_STEPS);
  });
});

describe('Lcd PRESETS page', () => {
  it('shows the 32 clean-room names of bank 1 with the selected slot highlighted and the SAVE hint', () => {
    const state = stubState('PRESETS', {}, { selectedSlot: 0 });
    const html = renderToStaticMarkup(<Lcd page="PRESETS" state={state} />);
    expect(html).toContain('data-page="PRESETS"');
    expect(html).toContain('data-bank="1"');
    expect(html).toContain('data-bank-count="8"');
    expect(html).toContain('data-field="bank">1/8<');
    expect(html).toContain('data-field="slot">1<');
    expect(html.split('data-slot-index="').length - 1).toBe(32);
    // Literal known preset from the clean-room bank (slot 0) and the selection.
    expect(html).toContain('>SUB GLASS<');
    expect(PRESETS[0].name).toBe('SUB GLASS');
    expect(html).toContain(
      'data-slot-index="1" data-selected="true"',
    );
    expect(html).toContain(
      'data-slot-index="2" data-selected="false"',
    );
    expect(html).toContain('SAVE');
    // Bank 1 holds slots 0..31; bank 2 names are not shown here.
    expect(html).not.toContain(`>${PRESETS[32].name}<`);
  });

  it('marks a saved user slot and shows the saved confirmation', () => {
    const base = createInitialState();
    const patch = { ...base.edit, name: 'MY VOICE', feedback: 3 };
    const state = stubState('PRESETS', {}, {
      selectedSlot: 0,
      userPresets: [{ slot: 0, name: 'MY VOICE', patch }],
    });
    const html = renderToStaticMarkup(<Lcd page="PRESETS" state={state} />);
    expect(html).toContain(
      'data-slot-index="1" data-selected="true" data-user="true"',
    );
    expect(html).toContain('data-marker="user"');
    expect(html).toContain('>MY VOICE<');
    expect(html).toContain('data-saved="true"');
    expect(html).toContain('Saved in slot 1.');
    expect(html).toContain(
      'data-slot-index="2" data-selected="false" data-user="false"',
    );
  });

  it('switches to bank 2 and slot 2 for selectedSlot 33', () => {
    const state = stubState('PRESETS', {}, { selectedSlot: 33 });
    const html = renderToStaticMarkup(<Lcd page="PRESETS" state={state} />);
    expect(html).toContain('data-bank="2"');
    expect(html).toContain('data-field="bank">2/8<');
    expect(html).toContain('data-field="slot">2<');
    expect(PRESETS[33].name).toBe('MALLET BED');
    expect(html).toContain('>MALLET BED<');
    expect(html).toContain(
      'data-slot-index="34" data-selected="true"',
    );
    expect(html).not.toContain('>SUB GLASS<');
  });

  it('puts row 33 in bank 2 when selectedSlot is 32', () => {
    const state = stubState('PRESETS', {}, { selectedSlot: 32 });
    const html = renderToStaticMarkup(<Lcd page="PRESETS" state={state} />);
    expect(html).toContain('data-bank="2"');
    expect(html).toContain('data-field="bank">2/8<');
    expect(html).toContain('data-field="slot">1<');
    expect(html).toContain('data-bank-size="32"');
    expect(html).toContain(`>${PRESETS[32].name}<`);
    expect(html).toContain(
      'data-slot-index="33" data-selected="true"',
    );
  });

  it('wrapBank moves whole banks and preserves the slot inside the bank', () => {
    const bank8Slot6 = 7 * 32 + 5;
    expect(wrapBank(bank8Slot6, 1)).toBe(5);
    expect(wrapBank(5, -1)).toBe(bank8Slot6);
    expect(wrapBank(33, 1)).toBe(2 * 32 + 1);
    expect(wrapBank(0, -1)).toBe(7 * 32);
    expect(wrapBank(2 * 32 + 7, 2)).toBe(4 * 32 + 7);
  });

  it('renders preset rows and bank buttons as real buttons', () => {
    const state = stubState('PRESETS', {}, { selectedSlot: 0 });
    const html = renderToStaticMarkup(
      <Lcd
        page="PRESETS"
        state={state}
        onSelectSlot={() => undefined}
        onBank={() => undefined}
      />,
    );
    expect(
      html.match(/<button type="button"[^>]*data-slot-index=/g)?.length,
    ).toBe(32);
    expect(html).toMatch(
      /<button type="button"[^>]*data-action="bank-prev"/,
    );
    expect(html).toMatch(
      /<button type="button"[^>]*data-action="bank-next"/,
    );
    expect(html).toContain('data-slot-index="1" data-selected="true"');
  });
});

describe('Lcd KIT page', () => {
  it('appears in PAGES right after ARP', () => {
    expect(PAGES).toContain('KIT');
    expect(PAGES.indexOf('KIT')).toBe(PAGES.indexOf('ARP') + 1);
    expect(PAGES.indexOf('SEQ')).toBe(PAGES.indexOf('KIT') + 1);
  });

  it('lists the six kits and all 16 pad names for an FM kit', () => {
    const base = createInitialState();
    const state = stubState('KIT', {}, {
      kit: { ...base.kit, on: true, activeKitId: 'fm-electro', padIndex: 0 },
    });
    const html = renderToStaticMarkup(<Lcd page="KIT" state={state} />);
    expect(html).toContain('data-page="KIT"');
    expect(html).toContain('data-kit="fm-electro"');
    expect(html).toContain('data-kit-on="true"');
    expect(html).toContain('data-field="kitOn">ON<');
    expect(html).toContain('data-field="kit">FM Electro<');
    expect(html).toContain('data-field="kitKind">FM<');
    expect(html).toContain('data-kit-count="6"');
    expect(html.split('data-kit-entry="').length - 1).toBe(DRUM_KITS.length);
    for (const kit of DRUM_KITS) {
      expect(html).toContain(`>${kit.label}<`);
    }
    expect(html).toContain('data-kit-entry="fm-electro" data-active="true"');
    expect(html).toContain('data-kit-entry="world" data-active="false"');
    expect(html.split('data-pad-index="').length - 1).toBe(16);
    for (const pad of DRUM_KITS[0].pads) {
      expect(html).toContain(`>${pad.label}<`);
    }
    expect(html).toContain('data-source="fm"');
  });

  it('renders kit rows, pads and the kit toggle as real buttons', () => {
    const state = stubState('KIT');
    const html = renderToStaticMarkup(
      <Lcd
        page="KIT"
        state={state}
        onSelectKit={() => undefined}
        onSelectPad={() => undefined}
        onToggleKit={() => undefined}
      />,
    );
    expect(
      html.match(/<button type="button"[^>]*data-kit-entry=/g)?.length,
    ).toBe(DRUM_KITS.length);
    expect(
      html.match(/<button type="button"[^>]*data-pad-index=/g)?.length,
    ).toBe(16);
    expect(html).toMatch(
      /<button type="button"[^>]*data-action="kit-toggle"/,
    );
  });

  it('marks the selected pad and shows the OFF badge when kit mode is off', () => {
    const base = createInitialState();
    const state = stubState('KIT', {}, {
      kit: { ...base.kit, on: false, activeKitId: 'beat', padIndex: 5 },
    });
    const html = renderToStaticMarkup(<Lcd page="KIT" state={state} />);
    expect(html).toContain('data-kit-on="false"');
    expect(html).toContain('data-field="kitOn">OFF<');
    expect(html).toContain('data-field="kit">Beat<');
    expect(html).toContain('data-field="kitKind">Sampled<');
    expect(html).toContain(
      'data-pad="5" data-pad-index="5" data-pad-selected="true"',
    );
    expect(html).toContain(
      'data-pad="0" data-pad-index="0" data-pad-selected="false"',
    );
    expect(html).toContain('data-source="sample"');
  });

  it('marks a pad assigned a recorded sample with MIC', () => {
    const base = createInitialState();
    const state = stubState('KIT', {}, {
      kit: {
        ...base.kit,
        on: true,
        activeKitId: 'fm-electro',
        padIndex: 2,
        overrides: [
          { kitId: 'fm-electro', padIndex: 2, recordingId: 'rec-1', gain: 1 },
        ],
      },
      recordings: [
        { id: 'rec-1', name: 'My take', sampleRate: 48000, durationMs: 500, frames: 24000 },
      ],
    });
    const html = renderToStaticMarkup(<Lcd page="KIT" state={state} />);
    expect(html).toContain(
      'data-pad="2" data-pad-index="2" data-pad-selected="true" data-source="mic"',
    );
    expect(html).toContain('data-marker="mic">MIC<');
    expect(html.split('data-marker="mic"').length - 1).toBe(1);
    expect(
      html.match(/data-pad="1" data-pad-index="1"[^>]*data-source="fm"/),
    ).not.toBeNull();
  });

  it('shows the kit fallback and NO PCM when an override PCM is missing', () => {
    const base = createInitialState();
    const state = stubState('KIT', {}, {
      kit: {
        ...base.kit,
        on: true,
        activeKitId: 'fm-electro',
        padIndex: 2,
        overrides: [
          { kitId: 'fm-electro', padIndex: 2, recordingId: 'rec-1', gain: 1 },
        ],
      },
      recordings: [
        {
          id: 'rec-1',
          name: 'My take',
          sampleRate: 48000,
          durationMs: 500,
          frames: 24000,
        },
      ],
    });
    const html = renderToStaticMarkup(
      <Lcd
        page="KIT"
        state={state}
        missingRecordings={new Set(['rec-1'])}
      />,
    );
    expect(html).toContain(
      'data-pad="2" data-pad-index="2" data-pad-selected="true" data-source="fm"',
    );
    expect(html).toContain('data-marker="missing-pcm">NO PCM<');
    expect(html).not.toContain('data-marker="mic"');
  });
});
