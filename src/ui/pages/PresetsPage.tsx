// PRESETS page of the LCD: the bank (1..8) and slot of the selected preset,
// the 32 clean-room preset names of the current bank with the selected one
// highlighted, a user marker on saved slots, and the SAVE hint or saved
// confirmation. English labels only.

import { BANKS, SLOTS_PER_BANK } from '../../engine/presets/index.ts';
import { PRESET_SLOT_COUNT } from '../../state/store.ts';
import type { StoreState } from '../../state/store.ts';

export interface PresetsPageProps {
  state: StoreState;
}

export function PresetsPage({ state }: PresetsPageProps) {
  const bankCount = BANKS.length;
  const slot = Math.min(
    PRESET_SLOT_COUNT - 1,
    Math.max(0, state.selectedSlot),
  );
  const bankIndex = Math.min(
    bankCount - 1,
    Math.max(0, Math.floor(slot / SLOTS_PER_BANK)),
  );
  const bankNumber = bankIndex + 1;
  const slotNumber = (slot % SLOTS_PER_BANK) + 1;
  const bankPresets = BANKS[bankIndex] ?? [];
  const userBySlot = new Map(
    state.userPresets.map((saved) => [saved.slot, saved] as const),
  );
  const selectedIsUser = userBySlot.has(slot);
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
      <p
        className="fm1-label"
        data-action="save"
        data-saved={selectedIsUser ? 'true' : 'false'}
      >
        {selectedIsUser
          ? `Saved in slot ${slotNumber}.`
          : `SAVE stores the edited voice in slot ${slotNumber}.`}
      </p>
      <ol
        className="fm1-op-list fm1-preset-list"
        data-bank-size={SLOTS_PER_BANK}
      >
        {bankPresets.map((preset, index) => {
          const presetSlot = bankIndex * SLOTS_PER_BANK + index;
          const selected = presetSlot === slot;
          const saved = userBySlot.get(presetSlot);
          const isUser = saved !== undefined;
          return (
            <li
              key={presetSlot}
              className="fm1-field fm1-preset-row"
              data-slot-index={presetSlot + 1}
              data-selected={selected ? 'true' : 'false'}
              data-user={isUser ? 'true' : 'false'}
            >
              <span className="fm1-label">{index + 1}</span>{' '}
              <span className="fm1-value">
                {saved !== undefined ? saved.name : preset.name}
              </span>
              {isUser ? (
                <>
                  {' '}
                  <span className="fm1-badge" data-marker="user">
                    *
                  </span>
                </>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
