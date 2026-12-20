// Clean-room preset bank check, runnable with plain Node 24 (types stripped):
//   node scripts/check-presets.mjs
// Asserts 128 presets, 4 banks of 32, every patch valid with zero errors,
// unique names <= 10 characters, unique serialized parameter sets and 16
// slots per family. Prints one summary line and exits non-zero on failure.

import { validatePatch } from '../src/engine/patch.ts';
import {
  BANKS,
  PRESETS,
  SLOTS_PER_BANK,
  getCategory,
  getPreset,
} from '../src/engine/presets/index.ts';

const EXPECTED_PRESETS = 128;
const EXPECTED_BANKS = 4;
const EXPECTED_FAMILIES = 8;
const EXPECTED_PER_FAMILY = 16;
const MAX_NAME_LENGTH = 10;
const BANK_LAYOUT = [
  ['basses', 'leads'],
  ['keys', 'pads'],
  ['plucks', 'brass'],
  ['bells', 'fx'],
];

const failures = [];

function fail(message) {
  failures.push(message);
}

function paramsKey(patch) {
  return JSON.stringify({
    algorithm: patch.algorithm,
    feedback: patch.feedback,
    transpose: patch.transpose,
    opEnableMask: patch.opEnableMask,
    pitchEnv: patch.pitchEnv,
    lfo: patch.lfo,
    operators: patch.operators,
  });
}

if (SLOTS_PER_BANK !== 32) {
  fail(`SLOTS_PER_BANK must be 32, got ${SLOTS_PER_BANK}`);
}
if (BANKS.length !== EXPECTED_BANKS) {
  fail(`BANKS must have ${EXPECTED_BANKS} banks, got ${BANKS.length}`);
}
if (PRESETS.length !== EXPECTED_PRESETS) {
  fail(`PRESETS must have ${EXPECTED_PRESETS} entries, got ${PRESETS.length}`);
}

const flattened = BANKS.flat();
if (flattened.length !== PRESETS.length) {
  fail(
    `BANKS flatten to ${flattened.length} entries, PRESETS has ${PRESETS.length}`,
  );
}
flattened.forEach((preset, index) => {
  if (PRESETS[index] !== preset) {
    fail(`PRESETS[${index}] does not match BANKS flat order`);
  }
});

const names = new Set();
const parameterSets = new Map();
const familyCounts = new Map();

PRESETS.forEach((preset, slot) => {
  const where = `slot ${slot} (${preset.name})`;

  const errors = validatePatch(preset);
  if (errors.length > 0) {
    fail(`${where}: validatePatch: ${errors.join('; ')}`);
  }
  if (typeof preset.name !== 'string' || preset.name.length === 0) {
    fail(`${where}: empty name`);
  } else if (preset.name.length > MAX_NAME_LENGTH) {
    fail(
      `${where}: name has ${preset.name.length} characters, max ${MAX_NAME_LENGTH}`,
    );
  }
  if (names.has(preset.name)) {
    fail(`${where}: duplicate name ${preset.name}`);
  }
  names.add(preset.name);

  const key = paramsKey(preset);
  if (parameterSets.has(key)) {
    fail(`${where}: parameter set duplicates slot ${parameterSets.get(key)}`);
  } else {
    parameterSets.set(key, slot);
  }

  familyCounts.set(
    preset.category,
    (familyCounts.get(preset.category) ?? 0) + 1,
  );

  const bankIndex = Math.floor(slot / SLOTS_PER_BANK);
  const half = slot % SLOTS_PER_BANK < EXPECTED_PER_FAMILY ? 0 : 1;
  const expectedCategory = BANK_LAYOUT[bankIndex]?.[half];
  if (preset.category !== expectedCategory) {
    fail(
      `${where}: expected category ${expectedCategory} in bank ${bankIndex + 1}, got ${preset.category}`,
    );
  }

  if (getPreset(slot) !== preset) {
    fail(`getPreset(${slot}) does not return the slot entry`);
  }
  if (getCategory(preset) !== preset.category) {
    fail(`getCategory(${where}) returned ${getCategory(preset)}`);
  }
});

if (familyCounts.size !== EXPECTED_FAMILIES) {
  fail(`expected ${EXPECTED_FAMILIES} families, got ${familyCounts.size}`);
}
for (const category of BANK_LAYOUT.flat()) {
  const count = familyCounts.get(category) ?? 0;
  if (count !== EXPECTED_PER_FAMILY) {
    fail(
      `family ${category} has ${count} slots, expected ${EXPECTED_PER_FAMILY}`,
    );
  }
}
for (const category of familyCounts.keys()) {
  if (!BANK_LAYOUT.flat().includes(category)) {
    fail(`unknown family ${category}`);
  }
}

for (const badSlot of [-1, 128, 1.5, Number.NaN]) {
  let threw = false;
  try {
    getPreset(badSlot);
  } catch {
    threw = true;
  }
  if (!threw) fail(`getPreset(${badSlot}) must throw a RangeError`);
}

if (failures.length > 0) {
  for (const message of failures) {
    console.error(`FAIL ${message}`);
  }
  console.error(`presets FAIL: ${failures.length} failure(s)`);
  process.exitCode = 1;
} else {
  console.log(
    `presets ok: ${PRESETS.length} presets, ${BANKS.length} banks x ${SLOTS_PER_BANK} slots, ` +
      `${familyCounts.size} families x ${EXPECTED_PER_FAMILY} slots, ` +
      `names unique ${names.size}/${PRESETS.length} (<=${MAX_NAME_LENGTH} chars), ` +
      `parameter sets unique ${parameterSets.size}/${PRESETS.length}, ` +
      `validatePatch errors 0`,
  );
}
