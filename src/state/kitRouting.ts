// Pure routing helpers for kit mode: map incoming notes onto the active
// kit's pads and own the recorded-sample id scheme shared with the store's
// `kitPatchForState` overrides (`rec-<recordingId>`).

import { KIT_PAD_BASE_NOTE, KIT_PAD_COUNT } from '../engine/drums.ts';
import type { KitPadWire } from '../engine/types.ts';
import { kitPatchForState } from './store.ts';
import type { StoreState } from './store.ts';

/** Sample id under which a recorded take's PCM is loaded into the engine. */
export function recordingSampleId(recordingId: string): string {
  return `rec-${recordingId}`;
}

/** Zero-based pad index for a MIDI note in 53..68, or null outside it. */
export function padIndexForNote(note: number): number | null {
  if (!Number.isInteger(note)) return null;
  const index = note - KIT_PAD_BASE_NOTE;
  return index >= 0 && index < KIT_PAD_COUNT ? index : null;
}

/**
 * Kit pad that a note should play while kit mode is on, using the same patch
 * the engine received (`hasSample` marks PCM already uploaded). Returns null
 * when kit mode is off or the note is outside the pad range.
 */
export function kitPadForStateNote(
  state: StoreState,
  note: number,
  hasSample?: (sampleId: string) => boolean,
): KitPadWire | null {
  if (!state.kit.on) return null;
  const index = padIndexForNote(note);
  if (index === null) return null;
  const patch = kitPatchForState(state, hasSample);
  return patch?.pads[index] ?? null;
}
