// Clean-room preset bank for fm1-web: 256 original patches in 8 banks of 32
// slots. Bank 1 holds basses (slots 0..15) then leads (16..31), bank 2 keys
// then pads, bank 3 plucks then brass, bank 4 bells then fx/percussion, bank
// 5 organs then strings, bank 6 winds then reeds, bank 7 mallets then choirs,
// bank 8 percussion then sweeps.
// Nothing here is copied from the M-VAVE factory dump, Dexed or any Yamaha
// ROM: every patch is original sound design built with the families-a
// helpers. Pure data plus lookups: no Web Audio, no DOM, no Math.random.

import type { Patch } from '../types.ts';
import { BASSES, KEYS, LEADS, PADS } from './families-a.ts';
import { BELLS, BRASS, FX, PLUCKS } from './families-b.ts';
import { ORGANS, REEDS, STRINGS, WINDS } from './families-c.ts';
import { CHOIRS, MALLETS, PERC, SWEEPS } from './families-d.ts';

/** The sixteen sound families, in bank order. */
export type PresetCategory =
  | 'basses'
  | 'leads'
  | 'keys'
  | 'pads'
  | 'plucks'
  | 'brass'
  | 'bells'
  | 'fx'
  | 'organs'
  | 'strings'
  | 'winds'
  | 'reeds'
  | 'mallets'
  | 'choirs'
  | 'perc'
  | 'sweeps';

export { ORGANS, REEDS, STRINGS, WINDS } from './families-c.ts';
export { CHOIRS, MALLETS, PERC, SWEEPS } from './families-d.ts';

/** One preset: the engine Patch plus the family it belongs to. */
export interface Preset extends Patch {
  category: PresetCategory;
}

/** Slots per bank; 8 banks x 32 = 256 presets in slot order. */
export const SLOTS_PER_BANK = 32;

/** Slots per family: each bank holds two families. */
export const PER_FAMILY = SLOTS_PER_BANK / 2;

/** Families in each bank, low half then high half, in bank order. */
export const BANK_LAYOUT: readonly (readonly PresetCategory[])[] = [
  ['basses', 'leads'],
  ['keys', 'pads'],
  ['plucks', 'brass'],
  ['bells', 'fx'],
  ['organs', 'strings'],
  ['winds', 'reeds'],
  ['mallets', 'choirs'],
  ['perc', 'sweeps'],
];

/** All family names flattened in bank order. */
export const PRESET_FAMILIES: readonly PresetCategory[] = BANK_LAYOUT.flat();

const FAMILY_PRESETS: Readonly<Record<PresetCategory, readonly Preset[]>> = {
  basses: BASSES,
  leads: LEADS,
  keys: KEYS,
  pads: PADS,
  plucks: PLUCKS,
  brass: BRASS,
  bells: BELLS,
  fx: FX,
  organs: ORGANS,
  strings: STRINGS,
  winds: WINDS,
  reeds: REEDS,
  mallets: MALLETS,
  choirs: CHOIRS,
  perc: PERC,
  sweeps: SWEEPS,
};

/**
 * The banks of presets in slot order, one per BANK_LAYOUT row:
 * bank 1 = basses + leads, bank 2 = keys + pads,
 * bank 3 = plucks + brass, bank 4 = bells + fx,
 * bank 5 = organs + strings, bank 6 = winds + reeds,
 * bank 7 = mallets + choirs, bank 8 = perc + sweeps.
 */
export const BANKS: readonly (readonly Preset[])[] = BANK_LAYOUT.map((bank) =>
  bank.flatMap((family) => FAMILY_PRESETS[family]),
);

/** All presets flattened in slot order (slot = bank * 32 + index). */
export const PRESETS: readonly Preset[] = BANKS.flat();

/** Return the preset for a 0-based slot (0..255); throws on bad slots. */
export function getPreset(slot: number): Preset {
  if (!Number.isInteger(slot) || slot < 0 || slot >= PRESETS.length) {
    throw new RangeError(
      `preset slot must be an integer 0..${PRESETS.length - 1}, got ${slot}`,
    );
  }
  return PRESETS[slot];
}

/**
 * Category of a clean-room preset: matched first by object identity, then by
 * name (so a structured clone of a preset still resolves). Returns null for
 * a voice that is not part of this bank.
 */
export function getCategory(patch: Patch): PresetCategory | null {
  const byRef = PRESETS.find((preset) => preset === patch);
  if (byRef !== undefined) return byRef.category;
  const byName = PRESETS.find((preset) => preset.name === patch.name);
  return byName === undefined ? null : byName.category;
}
