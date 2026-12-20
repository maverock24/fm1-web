// localStorage persistence for fm1-web: versioned keys for the edit buffer,
// the user preset bank and the global settings. Storage is injected through
// StorageLike so tests use a fake and the store stays free of DOM types.
// Every read is validated and clamped; corrupt JSON or an unexpected version
// falls back to defaults with a warning and never throws.

import type { Patch } from '../engine/types.ts';
import { clampPatch, defaultPatch, validatePatch } from '../engine/patch.ts';
import type { StoreState, UserPreset } from './store.ts';
import {
  clampEffects,
  clampPresetSlot,
  clampSettings,
  defaultEffects,
  defaultSettings,
} from './store.ts';

/** Envelope version written into every stored value. */
export const STORAGE_VERSION = 1;

export const EDIT_KEY = 'fm1web.v1.edit';
export const USER_PRESETS_KEY = 'fm1web.v1.userPresets';
export const SETTINGS_KEY = 'fm1web.v1.settings';
export const EFFECTS_KEY = 'fm1web.v1.effects';

/** The subset of Web Storage the persistence layer needs. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The slice of store state that is persisted. */
export type PersistedState = Pick<
  StoreState,
  'edit' | 'userPresets' | 'settings' | 'effects'
>;

export interface LoadResult {
  /** Only the keys that were present and valid are set. */
  state: Partial<PersistedState>;
  warnings: string[];
}

type RawEntry =
  | { kind: 'absent' }
  | { kind: 'ok'; data: unknown }
  | { kind: 'bad'; reason: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function readEntry(storage: StorageLike, key: string): RawEntry {
  let raw: unknown;
  try {
    raw = storage.getItem(key);
  } catch (err) {
    return {
      kind: 'bad',
      reason: `storage read failed (${errorText(err)})`,
    };
  }
  if (raw === null || raw === undefined) return { kind: 'absent' };
  if (typeof raw !== 'string') {
    return { kind: 'bad', reason: 'stored value is not a string' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'bad', reason: 'corrupt JSON' };
  }
  if (!isRecord(parsed)) {
    return { kind: 'bad', reason: 'stored value is not an object' };
  }
  if (parsed.version !== STORAGE_VERSION) {
    return {
      kind: 'bad',
      reason: `unsupported version ${String(parsed.version)}`,
    };
  }
  return { kind: 'ok', data: parsed.data };
}

/** Structural check then clamp and validate; null when unusable. */
function coercePatch(value: unknown): Patch | null {
  if (!isRecord(value)) return null;
  if (typeof value.name !== 'string') return null;
  if (!isRecord(value.pitchEnv) || !isRecord(value.lfo)) return null;
  if (!Array.isArray(value.operators) || value.operators.length !== 6) {
    return null;
  }
  if (!value.operators.every(isRecord)) return null;
  let clamped: Patch;
  try {
    clamped = clampPatch(value as unknown as Patch);
  } catch {
    return null;
  }
  return validatePatch(clamped).length === 0 ? clamped : null;
}

function coerceUserPresets(value: unknown, warnings: string[]): UserPreset[] | null {
  if (!Array.isArray(value)) return null;
  const presets: UserPreset[] = [];
  value.forEach((raw, index) => {
    if (!isRecord(raw)) {
      warnings.push(`${USER_PRESETS_KEY}: dropped invalid entry at index ${index}`);
      return;
    }
    const patch = coercePatch(raw.patch);
    if (patch === null || typeof raw.slot !== 'number') {
      warnings.push(`${USER_PRESETS_KEY}: dropped invalid entry at index ${index}`);
      return;
    }
    presets.push({
      slot: clampPresetSlot(raw.slot),
      name: patch.name,
      patch,
    });
  });
  return presets;
}

/**
 * Read the three versioned keys. Absent or unknown-version keys are skipped;
 * corrupt values fall back to defaults and add one warning each.
 */
export function loadState(storage: StorageLike): LoadResult {
  const state: Partial<PersistedState> = {};
  const warnings: string[] = [];

  const editEntry = readEntry(storage, EDIT_KEY);
  if (editEntry.kind === 'ok') {
    const patch = coercePatch(editEntry.data);
    if (patch === null) {
      warnings.push(`${EDIT_KEY}: invalid patch, using defaults`);
      state.edit = defaultPatch();
    } else {
      state.edit = patch;
    }
  } else if (editEntry.kind === 'bad') {
    warnings.push(`${EDIT_KEY}: ${editEntry.reason}, using defaults`);
    state.edit = defaultPatch();
  }

  const presetsEntry = readEntry(storage, USER_PRESETS_KEY);
  if (presetsEntry.kind === 'ok') {
    const presets = coerceUserPresets(presetsEntry.data, warnings);
    if (presets === null) {
      warnings.push(`${USER_PRESETS_KEY}: invalid user preset list, using defaults`);
      state.userPresets = [];
    } else {
      state.userPresets = presets;
    }
  } else if (presetsEntry.kind === 'bad') {
    warnings.push(`${USER_PRESETS_KEY}: ${presetsEntry.reason}, using defaults`);
    state.userPresets = [];
  }

  const settingsEntry = readEntry(storage, SETTINGS_KEY);
  if (settingsEntry.kind === 'ok') {
    state.settings = isRecord(settingsEntry.data)
      ? clampSettings(settingsEntry.data)
      : defaultSettings();
    if (!isRecord(settingsEntry.data)) {
      warnings.push(`${SETTINGS_KEY}: invalid settings, using defaults`);
    }
  } else if (settingsEntry.kind === 'bad') {
    warnings.push(`${SETTINGS_KEY}: ${settingsEntry.reason}, using defaults`);
    state.settings = defaultSettings();
  }

  const effectsEntry = readEntry(storage, EFFECTS_KEY);
  if (effectsEntry.kind === 'ok') {
    state.effects = isRecord(effectsEntry.data)
      ? clampEffects(effectsEntry.data)
      : defaultEffects();
    if (!isRecord(effectsEntry.data)) {
      warnings.push(`${EFFECTS_KEY}: invalid effects, using defaults`);
    }
  } else if (effectsEntry.kind === 'bad') {
    warnings.push(`${EFFECTS_KEY}: ${effectsEntry.reason}, using defaults`);
    state.effects = defaultEffects();
  }

  return { state, warnings };
}

function writeEntry(storage: StorageLike, key: string, data: unknown): void {
  const raw = JSON.stringify({ version: STORAGE_VERSION, data });
  try {
    storage.setItem(key, raw);
  } catch {
    // Quota or blocked storage: persistence is best-effort, never throw.
  }
}

/** Write edit buffer, user presets, settings and effects under versioned keys. */
export function saveState(storage: StorageLike, state: PersistedState): void {
  writeEntry(storage, EDIT_KEY, state.edit);
  writeEntry(storage, USER_PRESETS_KEY, state.userPresets);
  writeEntry(storage, SETTINGS_KEY, state.settings);
  writeEntry(storage, EFFECTS_KEY, state.effects);
}
