// localStorage persistence for fm1-web: versioned keys for the edit buffer,
// the user preset bank, the global settings, effects and kit/recording state.
// Storage is injected through StorageLike so tests use a fake and the store
// stays free of DOM types. Every read is validated and clamped; corrupt JSON
// or an unexpected version falls back to defaults with a warning and never
// throws. Recording PCM never touches localStorage: only metadata is stored.

import type { Patch } from '../engine/types.ts';
import { clampPatch, defaultPatch, validatePatch } from '../engine/patch.ts';
import type {
  KitState,
  PadOverride,
  RecordingMeta,
  StoreState,
  UserPreset,
} from './store.ts';
import {
  DEFAULT_PAD_GAIN,
  KIT_PAD_MAX,
  KIT_PAD_MIN,
  PAD_GAIN_MAX,
  PAD_GAIN_MIN,
  clampEffects,
  clampPadIndex,
  clampPresetSlot,
  clampRecordingMeta,
  clampSettings,
  defaultEffects,
  defaultKit,
  defaultSettings,
  isKnownKitId,
} from './store.ts';

/** Envelope version written into every stored value. */
export const STORAGE_VERSION = 1;

export const EDIT_KEY = 'fm1web.v1.edit';
export const USER_PRESETS_KEY = 'fm1web.v1.userPresets';
export const SETTINGS_KEY = 'fm1web.v1.settings';
export const EFFECTS_KEY = 'fm1web.v1.effects';
export const KIT_KEY = 'fm1web.v1.kit';

/** The subset of Web Storage the persistence layer needs. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The slice of store state that is persisted. */
export type PersistedState = Pick<
  StoreState,
  'edit' | 'userPresets' | 'settings' | 'effects' | 'kit' | 'recordings'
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

/** Validate recording metadata, dropping bad entries and any pcm field. */
function coerceRecordings(
  value: unknown,
  warnings: string[],
): RecordingMeta[] | null {
  if (!Array.isArray(value)) return null;
  const byId = new Map<string, RecordingMeta>();
  value.forEach((raw, index) => {
    const meta = clampRecordingMeta(raw);
    if (meta === null) {
      warnings.push(`${KIT_KEY}: dropped invalid recording at index ${index}`);
      return;
    }
    byId.set(meta.id, meta);
  });
  return [...byId.values()];
}

function coerceOverrides(
  value: unknown,
  recordings: readonly RecordingMeta[],
  warnings: string[],
): PadOverride[] {
  if (!Array.isArray(value)) return [];
  const recordingIds = new Set(recordings.map((rec) => rec.id));
  const overrides: PadOverride[] = [];
  value.forEach((raw, index) => {
    if (!isRecord(raw)) {
      warnings.push(`${KIT_KEY}: dropped invalid override at index ${index}`);
      return;
    }
    if (!isKnownKitId(raw.kitId)) {
      warnings.push(
        `${KIT_KEY}: dropped override with unknown kit id at index ${index}`,
      );
      return;
    }
    if (
      typeof raw.padIndex !== 'number' ||
      !Number.isInteger(raw.padIndex) ||
      raw.padIndex < KIT_PAD_MIN ||
      raw.padIndex > KIT_PAD_MAX
    ) {
      warnings.push(
        `${KIT_KEY}: dropped override with invalid pad index at index ${index}`,
      );
      return;
    }
    if (
      typeof raw.recordingId !== 'string' ||
      !recordingIds.has(raw.recordingId)
    ) {
      warnings.push(
        `${KIT_KEY}: dropped override referencing missing recording at index ${index}`,
      );
      return;
    }
    const gain =
      typeof raw.gain === 'number' && Number.isFinite(raw.gain)
        ? Math.min(PAD_GAIN_MAX, Math.max(PAD_GAIN_MIN, raw.gain))
        : DEFAULT_PAD_GAIN;
    const entry: PadOverride = {
      kitId: raw.kitId,
      padIndex: raw.padIndex,
      recordingId: raw.recordingId,
      gain,
    };
    const existing = overrides.findIndex(
      (candidate) =>
        candidate.kitId === entry.kitId &&
        candidate.padIndex === entry.padIndex,
    );
    if (existing >= 0) overrides[existing] = entry;
    else overrides.push(entry);
  });
  return overrides;
}

function coerceKit(
  value: unknown,
  recordings: readonly RecordingMeta[],
  warnings: string[],
): KitState {
  const defaults = defaultKit();
  if (!isRecord(value)) {
    warnings.push(`${KIT_KEY}: invalid kit state, using defaults`);
    return defaults;
  }
  const rawActive = value.activeKitId;
  let activeKitId = defaults.activeKitId;
  if (typeof rawActive === 'string' && isKnownKitId(rawActive)) {
    activeKitId = rawActive;
  } else if (rawActive !== undefined) {
    warnings.push(
      `${KIT_KEY}: unknown kit id ${String(rawActive)}, using default`,
    );
  }
  return {
    on: typeof value.on === 'boolean' ? value.on : defaults.on,
    activeKitId,
    padIndex: clampPadIndex(value.padIndex),
    overrides: coerceOverrides(value.overrides, recordings, warnings),
  };
}

/**
 * Read the five versioned keys. Absent or unknown-version keys are skipped
 * (the kit key falls back to defaults); corrupt values fall back to defaults
 * and add one warning each.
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

  const kitEntry = readEntry(storage, KIT_KEY);
  if (kitEntry.kind === 'ok') {
    if (!isRecord(kitEntry.data)) {
      warnings.push(`${KIT_KEY}: invalid kit payload, using defaults`);
      state.kit = defaultKit();
      state.recordings = [];
    } else {
      const rawRecordings = kitEntry.data.recordings;
      const recordings =
        rawRecordings === undefined
          ? []
          : coerceRecordings(rawRecordings, warnings);
      if (recordings === null) {
        warnings.push(`${KIT_KEY}: invalid recordings list, using defaults`);
        state.recordings = [];
      } else {
        state.recordings = recordings;
      }
      state.kit = coerceKit(kitEntry.data.kit, state.recordings, warnings);
    }
  } else if (kitEntry.kind === 'bad') {
    warnings.push(`${KIT_KEY}: ${kitEntry.reason}, using defaults`);
    state.kit = defaultKit();
    state.recordings = [];
  } else {
    state.kit = defaultKit();
    state.recordings = [];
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

function metadataOnly(recording: RecordingMeta): RecordingMeta {
  return {
    id: recording.id,
    name: recording.name,
    sampleRate: recording.sampleRate,
    durationMs: recording.durationMs,
    frames: recording.frames,
  };
}

/**
 * Write edit buffer, user presets, settings, effects and kit/recording metadata
 * under versioned keys. Recording PCM is never written to storage.
 */
export function saveState(storage: StorageLike, state: PersistedState): void {
  writeEntry(storage, EDIT_KEY, state.edit);
  writeEntry(storage, USER_PRESETS_KEY, state.userPresets);
  writeEntry(storage, SETTINGS_KEY, state.settings);
  writeEntry(storage, EFFECTS_KEY, state.effects);
  writeEntry(storage, KIT_KEY, {
    kit: {
      on: state.kit.on,
      activeKitId: state.kit.activeKitId,
      padIndex: state.kit.padIndex,
      overrides: state.kit.overrides.map((override) => ({
        kitId: override.kitId,
        padIndex: override.padIndex,
        recordingId: override.recordingId,
        gain: override.gain,
      })),
    },
    recordings: state.recordings.map(metadataOnly),
  });
}
