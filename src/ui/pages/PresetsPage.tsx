// PRESETS page of the LCD: the bank (1..4) and slot of the selected preset,
// the 32 clean-room preset names of the current bank with the selected one
// highlighted, and the SAVE hint. English labels only.

import { BANKS, SLOTS_PER_BANK } from '../../engine/presets/index.ts';
import type { StoreState } from '../../state/store.ts';

export interface PresetsPageProps {
  state: StoreState;
}

export function PresetsPage({ state }: PresetsPageProps) {
  const bankCount = BANKS.length;
  const slot = Math.min(
    bankCount * SLOTS_PER_BANK - 1,
    Math.max(0, state.selectedSlot),
  );
  const bankIndex = Math.min(
    bankCount - 1,
    Math.max(0, Math.floor(slot / SLOTS_PER_BANK)),
  );
  const bankNumber = bankIndex + 1;
  const slotNumber = (slot % SLOTS_PER_BANK) + 1;
  const bankPresets = BANKS[bankIndex] ?? [];
  return (
    <section
      className="fm1-page fm1-presets"
      data-page="PRESETS"
      data-bank={bankNumber}
      data-bank-count={bankCount}
      data-slot={slot + 1}
    >
      <header className="fm1-page-header">
        <h2 className="fm1-page-title">PRESETS</h2>
        <span className="fm1-badge" data-field="bank">
          {bankNumber}/{bankCount}
        </span>
        <span className="fm1-badge" data-field="slot">
          {slotNumber}
        </span>
      </header>
      <p className="fm1-label" data-action="save">
        SAVE stores the edited voice in slot {slotNumber}.
      </p>
      <ol
        className="fm1-op-list fm1-preset-list"
        data-bank-size={SLOTS_PER_BANK}
      >
        {bankPresets.map((preset, index) => {
          const presetSlot = bankIndex * SLOTS_PER_BANK + index;
          const selected = presetSlot === slot;
          return (
            <li
              key={preset.name}
              className="fm1-field fm1-preset-row"
              data-slot-index={presetSlot + 1}
              data-selected={selected ? 'true' : 'false'}
            >
              <span className="fm1-label">{index + 1}</span>{' '}
              <span className="fm1-value">{preset.name}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
