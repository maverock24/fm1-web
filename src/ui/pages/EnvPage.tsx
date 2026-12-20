// ENV page of the LCD: the selected operator's 4R/4L envelope, keyboard rate
// and level scaling, velocity sensitivity, output level and oscillator
// mode/coarse/fine/detune. Field names follow types.ts, labels are English.

import type { StoreState } from '../../state/store.ts';

export interface EnvPageProps {
  state: StoreState;
}

export function EnvPage({ state }: EnvPageProps) {
  // selectedOperator is 0..5 in ALGORITHM_TABLE column order: column 5 is
  // OP1 and column 0 is OP6, the same numbering the ALGORITHM page uses.
  const column = state.selectedOperator;
  const operatorNumber = 6 - column;
  const op = state.edit.operators[column];
  return (
    <section
      className="fm1-page fm1-env"
      data-page="ENV"
      data-operator={operatorNumber}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">ENV</h2>
        <span className="fm1-label">OP{operatorNumber}</span>
      </header>
      <div className="fm1-field">
        <span className="fm1-label">Mode</span>
        <span className="fm1-value" data-field="mode">
          {op.mode}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Coarse</span>
        <span className="fm1-value" data-field="coarse">
          {op.coarse}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Fine</span>
        <span className="fm1-value" data-field="fine">
          {op.fine}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Detune</span>
        <span className="fm1-value" data-field="detune">
          {op.detune}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">KRS</span>
        <span className="fm1-value" data-field="krs">
          {op.krs}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Vel Sens</span>
        <span className="fm1-value" data-field="velSens">
          {op.velSens}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Key Scale</span>
        <span className="fm1-value" data-field="keyScaling">
          {op.keyScaling}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Output</span>
        <span className="fm1-value" data-field="outputLevel">
          {op.outputLevel}
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Rates</span>
        <span className="fm1-value">
          <span data-field="r1">{op.r1}</span>{' '}
          <span data-field="r2">{op.r2}</span>{' '}
          <span data-field="r3">{op.r3}</span>{' '}
          <span data-field="r4">{op.r4}</span>
        </span>
      </div>
      <div className="fm1-field">
        <span className="fm1-label">Levels</span>
        <span className="fm1-value">
          <span data-field="l1">{op.l1}</span>{' '}
          <span data-field="l2">{op.l2}</span>{' '}
          <span data-field="l3">{op.l3}</span>{' '}
          <span data-field="l4">{op.l4}</span>
        </span>
      </div>
    </section>
  );
}
