// FX page of the LCD: the six post-mix effects in the fixed order filter,
// reverb, delay, distortion, chorus, phaser (research Q3 CC-table order),
// each with its on/off state and parameters, plus the effect channel the
// Effect Chn CC table listens on. English labels only.

import type {
  EffectsPatch,
  FilterType,
  ReverbType,
} from '../../engine/types.ts';
import type { StoreState } from '../../state/store.ts';

/** Silent effects chain: the same values the worklet starts from. */
export const DEFAULT_EFFECTS: EffectsPatch = {
  filter: { on: false, type: 'lp', cutoff: 0, q: 1 },
  reverb: { on: false, type: 'room', decay: 0, mix: 0 },
  delay: { on: false, decay: 0, rate: 0, mix: 0 },
  distortion: { on: false, gain: 0, tone: 0, level: 100 },
  chorus: { on: false, freq: 0, depth: 0, mix: 0 },
  phaser: { on: false, freq: 0, depth: 0, mix: 0 },
};

/** Fixed effect order from D10 / research Q3. */
export const FX_ORDER = [
  'filter',
  'reverb',
  'delay',
  'distortion',
  'chorus',
  'phaser',
] as const;

const FILTER_TYPE_NAMES: Record<FilterType, string> = {
  lp: 'LP',
  bp: 'BP',
  hp: 'HP',
};

const REVERB_TYPE_NAMES: Record<ReverbType, string> = {
  room: 'Room',
  hall: 'Hall',
  plate: 'Plate',
};

export interface FxPageProps {
  state: StoreState;
  /** Effects patch to show; defaults to the silent chain. */
  effects?: EffectsPatch;
}

interface FxParam {
  label: string;
  field: string;
  value: string | number;
}

interface FxRow {
  id: string;
  name: string;
  on: boolean;
  params: FxParam[];
}

function fxRows(fx: EffectsPatch): FxRow[] {
  return [
    {
      id: 'filter',
      name: 'Filter',
      on: fx.filter.on,
      params: [
        {
          label: 'Type',
          field: 'filter.type',
          value: FILTER_TYPE_NAMES[fx.filter.type] ?? 'LP',
        },
        { label: 'Cutoff', field: 'filter.cutoff', value: fx.filter.cutoff },
        { label: 'Q', field: 'filter.q', value: fx.filter.q },
      ],
    },
    {
      id: 'reverb',
      name: 'Reverb',
      on: fx.reverb.on,
      params: [
        {
          label: 'Type',
          field: 'reverb.type',
          value: REVERB_TYPE_NAMES[fx.reverb.type] ?? 'Room',
        },
        { label: 'Decay', field: 'reverb.decay', value: fx.reverb.decay },
        { label: 'Mix', field: 'reverb.mix', value: fx.reverb.mix },
      ],
    },
    {
      id: 'delay',
      name: 'Delay',
      on: fx.delay.on,
      params: [
        { label: 'Decay', field: 'delay.decay', value: fx.delay.decay },
        { label: 'Rate', field: 'delay.rate', value: fx.delay.rate },
        { label: 'Mix', field: 'delay.mix', value: fx.delay.mix },
      ],
    },
    {
      id: 'distortion',
      name: 'Distortion',
      on: fx.distortion.on,
      params: [
        { label: 'Gain', field: 'distortion.gain', value: fx.distortion.gain },
        { label: 'Tone', field: 'distortion.tone', value: fx.distortion.tone },
        {
          label: 'Level',
          field: 'distortion.level',
          value: fx.distortion.level,
        },
      ],
    },
    {
      id: 'chorus',
      name: 'Chorus',
      on: fx.chorus.on,
      params: [
        { label: 'Freq', field: 'chorus.freq', value: fx.chorus.freq },
        { label: 'Depth', field: 'chorus.depth', value: fx.chorus.depth },
        { label: 'Mix', field: 'chorus.mix', value: fx.chorus.mix },
      ],
    },
    {
      id: 'phaser',
      name: 'Phaser',
      on: fx.phaser.on,
      params: [
        { label: 'Freq', field: 'phaser.freq', value: fx.phaser.freq },
        { label: 'Depth', field: 'phaser.depth', value: fx.phaser.depth },
        { label: 'Mix', field: 'phaser.mix', value: fx.phaser.mix },
      ],
    },
  ];
}

export function FxPage({ state, effects = DEFAULT_EFFECTS }: FxPageProps) {
  const rows = fxRows(effects);
  return (
    <section
      className="fm1-page fm1-fx"
      data-page="FX"
      data-effect-channel={state.settings.effectChannel}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">FX</h2>
        <span className="fm1-label">CH{state.settings.effectChannel}</span>
      </header>
      <ol className="fm1-op-list" data-fx-order={FX_ORDER.join(',')}>
        {rows.map((row) => (
          <li
            key={row.id}
            className="fm1-field fm1-fx-row"
            data-effect={row.id}
            data-on={row.on ? 'true' : 'false'}
          >
            <span className="fm1-label">{row.name}</span>
            <span className="fm1-fx-params">
              <span className="fm1-badge" data-field="on">
                {row.on ? 'ON' : 'OFF'}
              </span>
              {row.params.map((param) => (
                <span key={param.field}>
                  <span className="fm1-label">{param.label}</span>{' '}
                  <span className="fm1-value" data-field={param.field}>
                    {param.value}
                  </span>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
