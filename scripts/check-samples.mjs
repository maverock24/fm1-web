// Sample kit validator, runnable with plain Node 24:
//   node scripts/check-samples.mjs
// Asserts 16 WAVs per enabled kit under public/samples/<kit>/, their RIFF/WAVE
// PCM s16le mono 44100 headers, duration 0.03-1.2 s, peak >= 0.1, total
// <= 4 MiB, and the provenance notes in SAMPLES.md and THIRD-PARTY-NOTICES.md.
// Prints one summary line and exits non-zero on failure.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KITS } from './build-samples.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLES_DIR = join(ROOT, 'public', 'samples');
const SAMPLES_MD = join(ROOT, 'SAMPLES.md');
const NOTICES_MD = join(ROOT, 'THIRD-PARTY-NOTICES.md');
const PAD_COUNT = 16;
const MIN_DURATION = 0.03;
const MAX_DURATION = 1.2;
const MIN_PEAK = 0.1;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

const failures = [];

function fail(message) {
  failures.push(message);
}

function expectedPadNames() {
  return Array.from(
    { length: PAD_COUNT },
    (_, index) => `p${String(index).padStart(2, '0')}.wav`,
  ).sort();
}

function parseWav(buffer, where) {
  if (buffer.length < 44) {
    fail(`${where}: too short for a WAV header`);
    return null;
  }
  if (buffer.toString('ascii', 0, 4) !== 'RIFF') {
    fail(`${where}: missing RIFF magic`);
  }
  if (buffer.toString('ascii', 8, 12) !== 'WAVE') {
    fail(`${where}: missing WAVE magic`);
  }
  let offset = 12;
  let fmt;
  let data;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size > buffer.length) {
      fail(`${where}: ${id.trim()} chunk overruns file`);
      return null;
    }
    if (id === 'fmt ') {
      fmt = {
        audioFormat: buffer.readUInt16LE(start),
        channels: buffer.readUInt16LE(start + 2),
        sampleRate: buffer.readUInt32LE(start + 4),
        byteRate: buffer.readUInt32LE(start + 8),
        blockAlign: buffer.readUInt16LE(start + 12),
        bitsPerSample: buffer.readUInt16LE(start + 14),
      };
    }
    if (id === 'data') {
      data = { start, size };
    }
    offset = start + size + (size % 2);
  }
  if (!fmt) {
    fail(`${where}: missing fmt chunk`);
    return null;
  }
  if (!data) {
    fail(`${where}: missing data chunk`);
    return null;
  }
  if (fmt.audioFormat !== 1) {
    fail(`${where}: audioFormat ${fmt.audioFormat}, expected PCM 1`);
  }
  if (fmt.channels !== 1) {
    fail(`${where}: channels ${fmt.channels}, expected 1`);
  }
  if (fmt.sampleRate !== 44100) {
    fail(`${where}: sampleRate ${fmt.sampleRate}, expected 44100`);
  }
  if (fmt.bitsPerSample !== 16) {
    fail(`${where}: bitsPerSample ${fmt.bitsPerSample}, expected 16`);
  }
  if (fmt.blockAlign !== 2) {
    fail(`${where}: blockAlign ${fmt.blockAlign}, expected 2`);
  }
  if (fmt.byteRate !== 88200) {
    fail(`${where}: byteRate ${fmt.byteRate}, expected 88200`);
  }
  if (data.size % 2 !== 0) {
    fail(`${where}: odd data size ${data.size}`);
    return null;
  }
  const frames = data.size / 2;
  const duration = frames / 44100;
  let peak = 0;
  for (let i = 0; i < frames; i += 1) {
    const sample = Math.abs(buffer.readInt16LE(data.start + i * 2));
    if (sample > peak) {
      peak = sample;
    }
  }
  if (duration < MIN_DURATION || duration > MAX_DURATION) {
    fail(
      `${where}: duration ${duration.toFixed(4)} s outside ` +
        `${MIN_DURATION}-${MAX_DURATION} s`,
    );
  }
  if (peak / 32768 < MIN_PEAK) {
    fail(`${where}: peak ${(peak / 32768).toFixed(4)} below ${MIN_PEAK}`);
  }
  return { duration, peak: peak / 32768 };
}

function findKitRow(markdown, kitId) {
  const pattern = new RegExp(`^\\|\\s*\`${kitId}\`\\s*\\|.*$`, 'm');
  const match = markdown.match(pattern);
  return match ? match[0] : null;
}

function checkProvenance(kitIds) {
  if (!existsSync(SAMPLES_MD)) {
    fail('SAMPLES.md is missing');
    return;
  }
  const samples = readFileSync(SAMPLES_MD, 'utf8');
  for (const kitId of kitIds) {
    const row = findKitRow(samples, kitId);
    if (!row) {
      fail(`SAMPLES.md: no source table row naming kit ${kitId}`);
      continue;
    }
    if (!row.includes('https://')) {
      fail(`SAMPLES.md: kit ${kitId} row has no licence URL`);
    }
  }
  const beatRow = findKitRow(samples, 'beat');
  if (!beatRow || !/CC0/.test(beatRow)) {
    fail('SAMPLES.md: beat row lacks CC0 provenance');
  }
  if (
    !beatRow ||
    !beatRow.includes('https://creativecommons.org/publicdomain/zero/1.0/')
  ) {
    fail('SAMPLES.md: beat row lacks the CC0 1.0 licence URL');
  }
  if (!existsSync(NOTICES_MD)) {
    fail('THIRD-PARTY-NOTICES.md is missing');
    return;
  }
  const notices = readFileSync(NOTICES_MD, 'utf8');
  if (!notices.includes('@teropa/drumkit')) {
    fail('THIRD-PARTY-NOTICES.md: missing @teropa/drumkit entry');
  }
  if (!notices.includes('MIT')) {
    fail('THIRD-PARTY-NOTICES.md: missing MIT attribution');
  }
  if (!notices.includes('1.1.0')) {
    fail('THIRD-PARTY-NOTICES.md: missing @teropa/drumkit version 1.1.0');
  }
  if (!notices.includes('CC0')) {
    fail('THIRD-PARTY-NOTICES.md: missing CC0 provenance note');
  }
  if (!notices.includes('freepats/synthesizer-percussion')) {
    fail('THIRD-PARTY-NOTICES.md: missing freepats/synthesizer-percussion');
  }
  if (
    (kitIds.includes('world') || kitIds.includes('acoustic')) &&
    !notices.includes('freepats/world-percussion')
  ) {
    fail('THIRD-PARTY-NOTICES.md: missing freepats/world-percussion');
  }
  if (kitIds.includes('acoustic')) {
    if (!notices.includes('DWSD')) {
      fail('THIRD-PARTY-NOTICES.md: missing DWSD sample attribution');
    }
    if (!notices.includes('CC-BY')) {
      fail('THIRD-PARTY-NOTICES.md: missing CC-BY sample licence');
    }
    if (!notices.includes('freesound.org')) {
      fail('THIRD-PARTY-NOTICES.md: missing freesound.org source URL');
    }
    const acousticRow = findKitRow(samples, 'acoustic');
    if (!acousticRow || !/CC-BY/.test(acousticRow)) {
      fail('SAMPLES.md: acoustic row lacks CC-BY provenance');
    }
    if (!acousticRow || !acousticRow.includes('/licenses/by/')) {
      fail('SAMPLES.md: acoustic row lacks the CC-BY licence URL');
    }
  }
}

function main() {
  const kitIds = Object.keys(KITS);
  if (kitIds.length === 0) {
    fail('KITS has no enabled kits');
  }
  let totalBytes = 0;
  let totalFiles = 0;
  const expectedNames = expectedPadNames();

  for (const kitId of kitIds) {
    const dir = join(SAMPLES_DIR, kitId);
    if (!existsSync(dir)) {
      fail(`missing directory public/samples/${kitId}`);
      continue;
    }
    const names = readdirSync(dir).sort();
    if (
      names.length !== PAD_COUNT ||
      names.some((name, index) => name !== expectedNames[index])
    ) {
      fail(
        `public/samples/${kitId}: expected ${expectedNames.join(',')}, ` +
          `got ${names.join(',')}`,
      );
    }
    for (const name of expectedNames) {
      const path = join(dir, name);
      if (!existsSync(path)) {
        continue;
      }
      const stats = statSync(path);
      totalBytes += stats.size;
      totalFiles += 1;
      const buffer = readFileSync(path);
      parseWav(buffer, `public/samples/${kitId}/${name}`);
    }
  }

  if (totalBytes > MAX_TOTAL_BYTES) {
    fail(`total ${totalBytes} bytes exceeds ${MAX_TOTAL_BYTES} bytes (4 MiB)`);
  }
  checkProvenance(kitIds);

  if (failures.length > 0) {
    for (const message of failures) {
      console.error(`FAIL ${message}`);
    }
    console.error(`samples FAIL: ${failures.length} failure(s)`);
    process.exitCode = 1;
    return;
  }
  const kitWord = kitIds.length === 1 ? 'kit' : 'kits';
  console.log(
    `samples ok: ${kitIds.length} ${kitWord}, ${totalFiles} files, ` +
      `${totalBytes} bytes`,
  );
}

main();
