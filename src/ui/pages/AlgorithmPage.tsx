// ALGORITHM page of the LCD: draws the 6-operator routing of the current
// algorithm from ALGORITHM_TABLE as text/CSS, no canvas. Each operator row
// shows its 1-based operator number, carrier/modulator role, feedback marker
// and ratio or fixed frequency readout.

import type { StoreState } from '../../state/store.ts';
import type { OperatorPatch } from '../../engine/types.ts';
import {
  ALGORITHM_TABLE,
  carriersOf,
  feedbackOp,
} from '../../engine/algorithms.ts';
import { fixedFrequencyHz } from '../../engine/operator.ts';

export interface AlgorithmPageProps {
  state: StoreState;
}

/** Frequency readout for one operator: ratio multiplier or fixed Hz. */
export function frequencyReadout(op: OperatorPatch): string {
  if (op.mode === 'fixed') {
    return `${fixedFrequencyHz(op.coarse, op.fine).toFixed(1)} Hz`;
  }
  const coarse = op.coarse === 0 ? 0.5 : op.coarse;
  const ratio = coarse + op.fine / 100;
  return `${ratio.toFixed(2)}x`;
}

export function AlgorithmPage({ state }: AlgorithmPageProps) {
  const algorithm = state.edit.algorithm;
  const algorithmNumber = algorithm + 1;
  const row = ALGORITHM_TABLE[algorithm];
  const carriers = new Set(carriersOf(algorithm));
  const feedbackColumn = feedbackOp(algorithm);

  const operators = [];
  for (let number = 1; number <= 6; number++) {
    const column = 6 - number;
    const op = state.edit.operators[column];
    const isCarrier = carriers.has(column);
    const isFeedback = column === feedbackColumn;
    operators.push(
      <li
        key={number}
        className="fm1-op-row"
        data-operator={number}
        data-role={isCarrier ? 'carrier' : 'modulator'}
        data-feedback={isFeedback ? 'yes' : 'no'}
      >
        <span className="fm1-op-number">OP{number}</span>
        <span className="fm1-op-role">{isCarrier ? 'CARRIER' : 'MOD'}</span>
        {isFeedback ? (
          <span className="fm1-badge fm1-feedback-badge">FB</span>
        ) : (
          <span />
        )}
        <span className="fm1-op-freq">{frequencyReadout(op)}</span>
      </li>,
    );
  }

  // Referencing row keeps the table dependency explicit: the row length is
  // always six columns in operator order OP6..OP1.
  const columns = row.length;
  return (
    <section
      className="fm1-page fm1-algorithm"
      data-page="ALGORITHM"
      data-algorithm={algorithm}
      data-columns={columns}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">ALGORITHM</h2>
        <span className="fm1-label">#{algorithmNumber}</span>
      </header>
      <div className="fm1-summary">
        <span data-field="algorithm">Algorithm: {algorithmNumber}</span>
        <span data-field="feedback">Feedback: {state.edit.feedback}</span>
      </div>
      <ol className="fm1-op-list">{operators}</ol>
    </section>
  );
}
