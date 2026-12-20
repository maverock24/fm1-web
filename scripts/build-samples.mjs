// Sample kit builder, runnable with plain Node 24:
//   node scripts/build-samples.mjs --kit beat
//   node scripts/build-samples.mjs --kit acoustic
//   node scripts/build-samples.mjs --kit world
// Fetches the licensed sources into SAMPLE_SRC (default /tmp/fm1web-sample-src),
// asserts their licence files, converts the kit's 16 pads with ffmpeg to
// public/samples/<kit>/pNN.wav (mono, 44100 Hz, s16, <= 0.8 s, trimmed and
// faded) and fails if the total under public/samples exceeds 4 MiB.

import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE_SRC = process.env.SAMPLE_SRC || '/tmp/fm1web-sample-src';
const SAMPLES_DIR = join(ROOT, 'public', 'samples');
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const MAX_TRIM_SEC = 0.8;

// Every source used by a kit. `dir` is relative to SAMPLE_SRC.
const SOURCES = {
  'synthesizer-percussion': {
    kind: 'git',
    url: 'https://github.com/freepats/synthesizer-percussion',
    dir: 'synthesizer-percussion',
    licenceFile: 'LICENSE',
    licenceNeedle: 'CC0',
  },
  'world-percussion': {
    kind: 'git',
    url: 'https://github.com/freepats/world-percussion',
    branch: '2020-09-05',
    dir: 'world-percussion',
    licenceFile: 'LICENSE.txt',
    licenceNeedle: 'CC0',
  },
  teropa: {
    kind: 'npm',
    spec: '@teropa/drumkit@1.1.0',
    name: '@teropa/drumkit',
    version: '1.1.0',
    dir: 'teropa',
    licence: 'MIT',
  },
};

// kit id -> 16 pads in pad order (note 53 + index). `src` names a SOURCES
// entry, `file` is the path inside that source, `trimSec` caps the duration.
export const KITS = {
  beat: [
    {
      file: 'samples/Kick04.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.3,
    },
    {
      file: 'samples/Kick06.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.4,
    },
    {
      file: 'samples/Snare09.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.3,
    },
    {
      file: 'samples/Snare14.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.4,
    },
    {
      file: 'samples/ClosedHiHat01-01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.25,
    },
    {
      file: 'samples/ClosedHiHat02-01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.35,
    },
    {
      file: 'samples/OpenHiHat02-01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.45,
    },
    {
      file: 'samples/LowTom02-01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.6,
    },
    {
      file: 'samples/MidTom02-01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.6,
    },
    {
      file: 'samples/HighTom02-01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.6,
    },
    {
      file: 'samples/Clap01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.8,
    },
    {
      file: 'samples/Claves01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.1,
    },
    {
      file: 'samples/Cymbal01-01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.8,
    },
    {
      file: 'samples/Cymbal02.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.8,
    },
    {
      file: 'samples/Shaker04.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.1,
    },
    {
      file: 'samples/ShakerLong01.flac',
      src: 'synthesizer-percussion',
      trimSec: 0.2,
    },
  ],
  acoustic: [
    { file: 'package/dist/assets/kick.mp3', src: 'teropa', trimSec: 0.5 },
    { file: 'package/dist/assets/snare.mp3', src: 'teropa', trimSec: 0.6 },
    { file: 'package/dist/assets/snare2.mp3', src: 'teropa', trimSec: 0.6 },
    { file: 'package/dist/assets/snare3.mp3', src: 'teropa', trimSec: 0.5 },
    { file: 'package/dist/assets/hatClosed.mp3', src: 'teropa', trimSec: 0.25 },
    { file: 'package/dist/assets/hatClosed2.mp3', src: 'teropa', trimSec: 0.4 },
    { file: 'package/dist/assets/hatOpen.mp3', src: 'teropa', trimSec: 0.45 },
    { file: 'package/dist/assets/hatOpen2.mp3', src: 'teropa', trimSec: 0.5 },
    { file: 'package/dist/assets/tomLow.mp3', src: 'teropa', trimSec: 0.75 },
    { file: 'package/dist/assets/tomMid.mp3', src: 'teropa', trimSec: 0.8 },
    { file: 'package/dist/assets/tomHigh.mp3', src: 'teropa', trimSec: 0.7 },
    { file: 'package/dist/assets/crash.mp3', src: 'teropa', trimSec: 0.8 },
    { file: 'package/dist/assets/ride.mp3', src: 'teropa', trimSec: 0.8 },
    {
      file: 'samples/HandClap/01_02.flac',
      src: 'world-percussion',
      trimSec: 0.5,
    },
    {
      file: 'samples/HandClap/01_05.flac',
      src: 'world-percussion',
      trimSec: 0.45,
    },
    {
      file: 'samples/HandClap/02_02.flac',
      src: 'world-percussion',
      trimSec: 0.4,
    },
  ],
  world: [
    {
      file: 'samples/HandClap/01_03.flac',
      src: 'world-percussion',
      trimSec: 0.4,
    },
    {
      file: 'samples/CajonFlamenco/101.flac',
      src: 'world-percussion',
      trimSec: 0.45,
    },
    {
      file: 'samples/CajonFlamenco/217.flac',
      src: 'world-percussion',
      trimSec: 0.35,
    },
    {
      file: 'samples/Bongos/1_01.flac',
      src: 'world-percussion',
      trimSec: 0.7,
    },
    {
      file: 'samples/Bongos/2_01.flac',
      src: 'world-percussion',
      trimSec: 0.55,
    },
    {
      file: 'samples/Bongos/2_06.flac',
      src: 'world-percussion',
      trimSec: 0.55,
    },
    {
      file: 'samples/HighConga/v2_01_01.flac',
      src: 'world-percussion',
      trimSec: 0.75,
    },
    {
      file: 'samples/LowConga/v3_01_01.flac',
      src: 'world-percussion',
      trimSec: 0.75,
    },
    {
      file: 'samples/Darbuka/doom_01_01.flac',
      src: 'world-percussion',
      trimSec: 0.8,
    },
    {
      file: 'samples/Darbuka/tak_02_01.flac',
      src: 'world-percussion',
      trimSec: 0.6,
    },
    {
      file: 'samples/Darbuka/pa_03_01.flac',
      src: 'world-percussion',
      trimSec: 0.65,
    },
    {
      file: 'samples/Claves/01.flac',
      src: 'world-percussion',
      trimSec: 0.55,
    },
    {
      file: 'samples/Castanets/01.flac',
      src: 'world-percussion',
      trimSec: 0.35,
    },
    {
      file: 'samples/Maracas/01_01.flac',
      src: 'world-percussion',
      trimSec: 0.4,
    },
    {
      file: 'samples/Tambourine/01_01.flac',
      src: 'world-percussion',
      trimSec: 0.35,
    },
    {
      file: 'samples/EggShaker/slow_01.wav',
      src: 'world-percussion',
      trimSec: 0.3,
    },
  ],
};

function run(cmd, args, cwd, options = {}) {
  return execFileSync(cmd, args, {
    cwd,
    stdio: options.capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: options.capture ? 'utf8' : undefined,
  });
}

function assertGitLicence(source, dest) {
  const licencePath = join(dest, source.licenceFile);
  if (!existsSync(licencePath)) {
    throw new Error(`missing licence file ${licencePath}`);
  }
  const text = readFileSync(licencePath, 'utf8');
  if (!text.includes(source.licenceNeedle)) {
    throw new Error(
      `${licencePath} does not contain "${source.licenceNeedle}"`,
    );
  }
}

function assertNpmLicence(source, dest) {
  const manifestPath = join(dest, 'package', 'package.json');
  if (!existsSync(manifestPath)) {
    throw new Error(`missing ${manifestPath}`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.name !== source.name) {
    throw new Error(`${manifestPath}: name ${manifest.name}`);
  }
  if (manifest.version !== source.version) {
    throw new Error(`${manifestPath}: version ${manifest.version}`);
  }
  if (manifest.license !== source.licence) {
    throw new Error(`${manifestPath}: license ${manifest.license}`);
  }
}

function prepareSource(id, source) {
  const dest = join(SAMPLE_SRC, source.dir);
  if (source.kind === 'git') {
    if (!existsSync(join(dest, '.git'))) {
      const args = ['clone', '--depth', '1'];
      if (source.branch) {
        args.push('--branch', source.branch);
      }
      args.push(source.url, dest);
      run('git', args, SAMPLE_SRC);
    }
    assertGitLicence(source, dest);
    return;
  }
  if (source.kind === 'npm') {
    if (!existsSync(join(dest, 'package', 'package.json'))) {
      rmSync(dest, { recursive: true, force: true });
      mkdirSync(dest, { recursive: true });
      const output = run('npm', ['pack', source.spec], SAMPLE_SRC, {
        capture: true,
      });
      const tgzName = output.trim().split('\n').pop().trim();
      const tgzPath = join(SAMPLE_SRC, tgzName);
      if (!existsSync(tgzPath)) {
        throw new Error(`npm pack did not produce ${tgzPath}`);
      }
      run('tar', ['-xzf', tgzPath, '-C', dest], SAMPLE_SRC);
    }
    assertNpmLicence(source, dest);
    return;
  }
  throw new Error(`unknown source kind for ${id}`);
}

function prepareSources() {
  mkdirSync(SAMPLE_SRC, { recursive: true });
  for (const [id, source] of Object.entries(SOURCES)) {
    prepareSource(id, source);
  }
}

function probeDuration(path) {
  const output = run(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=nw=1:nk=1',
      path,
    ],
    ROOT,
    { capture: true },
  );
  const duration = Number.parseFloat(output.trim());
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`cannot read duration of ${path}`);
  }
  return duration;
}

function convertPad(srcPath, outPath, trimSec) {
  if (!existsSync(srcPath)) {
    throw new Error(`missing source file ${srcPath}`);
  }
  if (!(trimSec > 0 && trimSec <= MAX_TRIM_SEC)) {
    throw new Error(`trimSec ${trimSec} out of range for ${srcPath}`);
  }
  const duration = Math.min(probeDuration(srcPath), trimSec);
  const fadeStart = Math.max(0, duration - 0.01).toFixed(4);
  const filter =
    'silenceremove=start_periods=1:start_threshold=-50dB,' +
    `afade=t=out:st=${fadeStart}:d=0.01`;
  run(
    'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-i',
      srcPath,
      '-ac',
      '1',
      '-ar',
      '44100',
      '-sample_fmt',
      's16',
      '-t',
      duration.toFixed(4),
      '-af',
      filter,
      '-c:a',
      'pcm_s16le',
      '-f',
      'wav',
      outPath,
    ],
    ROOT,
  );
}

function directoryBytes(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    total += entry.isDirectory() ? directoryBytes(path) : statSync(path).size;
  }
  return total;
}

function totalSampleBytes() {
  let total = 0;
  for (const kitId of Object.keys(KITS)) {
    const dir = join(SAMPLES_DIR, kitId);
    if (existsSync(dir)) {
      total += directoryBytes(dir);
    }
  }
  return total;
}

function buildKit(kitId) {
  const pads = KITS[kitId];
  if (!Array.isArray(pads) || pads.length !== 16) {
    throw new Error(`kit ${kitId} must define 16 pads`);
  }
  prepareSources();
  const outDir = join(SAMPLES_DIR, kitId);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  pads.forEach((pad, index) => {
    const source = SOURCES[pad.src];
    if (!source) {
      throw new Error(`pad ${kitId} p${index}: unknown src ${pad.src}`);
    }
    const srcPath = join(SAMPLE_SRC, source.dir, pad.file);
    const outPath = join(outDir, `p${String(index).padStart(2, '0')}.wav`);
    convertPad(srcPath, outPath, pad.trimSec);
  });
  const kitBytes = directoryBytes(outDir);
  console.log(`${kitId}: ${pads.length} pads, ${kitBytes} bytes`);
  const total = totalSampleBytes();
  console.log(`total: ${total} bytes`);
  return total;
}

function main(argv) {
  const kitIndex = argv.indexOf('--kit');
  const kitId = kitIndex === -1 ? undefined : argv[kitIndex + 1];
  if (!kitId) {
    console.error('usage: node scripts/build-samples.mjs --kit <id>');
    return 1;
  }
  if (!(kitId in KITS)) {
    console.error(
      `unknown kit ${kitId} (known: ${Object.keys(KITS).join(', ')})`,
    );
    return 1;
  }
  try {
    const total = buildKit(kitId);
    if (total > MAX_TOTAL_BYTES) {
      console.error(
        `total ${total} bytes exceeds ${MAX_TOTAL_BYTES} bytes (4 MiB)`,
      );
      return 1;
    }
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
