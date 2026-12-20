# Sampled drum kits — sources and licences

Every sample file under `public/samples/<kit>/` comes from one of the sources below. The sampled
kits are built by `scripts/build-samples.mjs` from local copies of these sources and validated by
`scripts/check-samples.mjs`. Recorded user takes never leave the browser (IndexedDB).

## Tooling probe (2026-12-20, this machine)

- Present: `unzip`, `ffmpeg`, `flac`, `python3`.
- Absent: `7z`, `7za`, `7zr`, `bsdtar`, Python `py7zr` (`ModuleNotFoundError`).
- Consequence: the `.7z` release archives on freepats.zenvoid.org are not used. Samples come from
  the GitHub clones and the npm tarball below, all reachable with `git clone` / `npm pack`.

## Sources

| Kit | Source | Repo / tag | Licence | Licence URL |
| --- | --- | --- | --- | --- |
| `beat` | FreePats Synthesizer Percussion | https://github.com/freepats/synthesizer-percussion (`--depth 1`) | CC0 1.0 Universal | https://creativecommons.org/publicdomain/zero/1.0/ |
| `acoustic` | `@teropa/drumkit` v1.1.0 (13 one-shots; code MIT, samples CC-BY 3.0 per the linked freesound pages; attribution in `THIRD-PARTY-NOTICES.md`) + 3 claps from FreePats World and Rare Percussion | npm `@teropa/drumkit@1.1.0`; https://github.com/freepats/world-percussion (`--depth 1 --branch 2020-09-05`) | MIT (package code) + CC-BY 3.0 (13 samples, DWSD's Deep House Drum kit via freesound.org, see THIRD-PARTY-NOTICES.md) + CC0 1.0 Universal (3 FreePats claps) | https://opensource.org/license/mit ; https://creativecommons.org/licenses/by/3.0/ ; https://creativecommons.org/publicdomain/zero/1.0/ |
| `world` | FreePats World and Rare Percussion | https://github.com/freepats/world-percussion (`--depth 1 --branch 2020-09-05`) | CC0 1.0 Universal | https://creativecommons.org/publicdomain/zero/1.0/ |

## Commands used to fetch and build (`SAMPLE_SRC` defaults to `/tmp/fm1web-sample-src`)

```sh
timeout 180 git clone --depth 1 https://github.com/freepats/synthesizer-percussion /tmp/fm1web-sample-src/synthesizer-percussion
timeout 180 git clone --depth 1 --branch 2020-09-05 https://github.com/freepats/world-percussion /tmp/fm1web-sample-src/world-percussion
timeout 120 npm pack @teropa/drumkit@1.1.0   # extracted into /tmp/fm1web-sample-src/teropa
timeout 300 node scripts/build-samples.mjs --kit beat
timeout 300 node scripts/build-samples.mjs --kit acoustic
timeout 300 node scripts/build-samples.mjs --kit world
```

`scripts/build-samples.mjs` runs the clones and `npm pack` itself when the source copy is missing,
asserts the licence files, then converts each pad to mono 44100 Hz 16-bit PCM WAV with leading
silence removed and a 10 ms fade out.

## `beat` kit (FreePats Synthesizer Percussion, CC0 1.0 Universal)

All 16 pads come from `samples/` in the cloned `freepats/synthesizer-percussion` tree (licence file
`LICENSE` contains "CC0 1.0 Universal", https://creativecommons.org/publicdomain/zero/1.0/).

| Pad | Note | Label | Source file | Output | Bytes |
| --- | --- | --- | --- | --- | --- |
| p00 | 53 | Kick 1 | `samples/Kick04.flac` | `public/samples/beat/p00.wav` | 20028 |
| p01 | 54 | Kick 2 | `samples/Kick06.flac` | `public/samples/beat/p01.wav` | 33738 |
| p02 | 55 | Snare 1 | `samples/Snare09.flac` | `public/samples/beat/p02.wav` | 19654 |
| p03 | 56 | Snare 2 | `samples/Snare14.flac` | `public/samples/beat/p03.wav` | 29114 |
| p04 | 57 | Closed hat 1 | `samples/ClosedHiHat01-01.flac` | `public/samples/beat/p04.wav` | 16076 |
| p05 | 58 | Closed hat 2 | `samples/ClosedHiHat02-01.flac` | `public/samples/beat/p05.wav` | 28846 |
| p06 | 59 | Open hat | `samples/OpenHiHat02-01.flac` | `public/samples/beat/p06.wav` | 35914 |
| p07 | 60 | Low tom | `samples/LowTom02-01.flac` | `public/samples/beat/p07.wav` | 47246 |
| p08 | 61 | Mid tom | `samples/MidTom02-01.flac` | `public/samples/beat/p08.wav` | 47468 |
| p09 | 62 | High tom | `samples/HighTom02-01.flac` | `public/samples/beat/p09.wav` | 47370 |
| p10 | 63 | Clap | `samples/Clap01.flac` | `public/samples/beat/p10.wav` | 70638 |
| p11 | 64 | Claves | `samples/Claves01.flac` | `public/samples/beat/p11.wav` | 4708 |
| p12 | 65 | Cymbal 1 | `samples/Cymbal01-01.flac` | `public/samples/beat/p12.wav` | 70638 |
| p13 | 66 | Cymbal 2 | `samples/Cymbal02.flac` | `public/samples/beat/p13.wav` | 70638 |
| p14 | 67 | Shaker | `samples/Shaker04.flac` | `public/samples/beat/p14.wav` | 5326 |
| p15 | 68 | Shaker long | `samples/ShakerLong01.flac` | `public/samples/beat/p15.wav` | 14718 |

## `acoustic` kit (`@teropa/drumkit` 1.1.0 + FreePats claps)

Pads 0-12 come from `package/dist/assets/` inside the `@teropa/drumkit@1.1.0` npm tarball (code MIT;
sample provenance in `THIRD-PARTY-NOTICES.md`). Pads 13-15 come from `samples/HandClap/` in the
cloned `freepats/world-percussion` tree (CC0 1.0 Universal).

| Pad | Note | Label | Source file | Output | Bytes |
| --- | --- | --- | --- | --- | --- |
| p00 | 53 | Kick | `package/dist/assets/kick.mp3` (teropa) | `public/samples/acoustic/p00.wav` | 43502 |
| p01 | 54 | Snare 1 | `package/dist/assets/snare.mp3` (teropa) | `public/samples/acoustic/p01.wav` | 48824 |
| p02 | 55 | Snare 2 | `package/dist/assets/snare2.mp3` (teropa) | `public/samples/acoustic/p02.wav` | 52998 |
| p03 | 56 | Snare 3 | `package/dist/assets/snare3.mp3` (teropa) | `public/samples/acoustic/p03.wav` | 44178 |
| p04 | 57 | Closed hat 1 | `package/dist/assets/hatClosed.mp3` (teropa) | `public/samples/acoustic/p04.wav` | 20538 |
| p05 | 58 | Closed hat 2 | `package/dist/assets/hatClosed2.mp3` (teropa) | `public/samples/acoustic/p05.wav` | 33850 |
| p06 | 59 | Open hat 1 | `package/dist/assets/hatOpen.mp3` (teropa) | `public/samples/acoustic/p06.wav` | 21748 |
| p07 | 60 | Open hat 2 | `package/dist/assets/hatOpen2.mp3` (teropa) | `public/samples/acoustic/p07.wav` | 38132 |
| p08 | 61 | Low tom | `package/dist/assets/tomLow.mp3` (teropa) | `public/samples/acoustic/p08.wav` | 66166 |
| p09 | 62 | Mid tom | `package/dist/assets/tomMid.mp3` (teropa) | `public/samples/acoustic/p09.wav` | 70638 |
| p10 | 63 | High tom | `package/dist/assets/tomHigh.mp3` (teropa) | `public/samples/acoustic/p10.wav` | 60636 |
| p11 | 64 | Crash | `package/dist/assets/crash.mp3` (teropa) | `public/samples/acoustic/p11.wav` | 70638 |
| p12 | 65 | Ride | `package/dist/assets/ride.mp3` (teropa) | `public/samples/acoustic/p12.wav` | 69270 |
| p13 | 66 | Clap 1 | `samples/HandClap/01_02.flac` (world-percussion) | `public/samples/acoustic/p13.wav` | 35658 |
| p14 | 67 | Clap 2 | `samples/HandClap/01_05.flac` (world-percussion) | `public/samples/acoustic/p14.wav` | 32588 |
| p15 | 68 | Clap 3 | `samples/HandClap/02_02.flac` (world-percussion) | `public/samples/acoustic/p15.wav` | 23566 |

## `world` kit (FreePats World and Rare Percussion, CC0 1.0 Universal)

All 16 pads come from `samples/` in the cloned `freepats/world-percussion` tree (branch
`2020-09-05`, licence file `LICENSE.txt` contains "CC0 1.0 Universal",
https://creativecommons.org/publicdomain/zero/1.0/). Pads were chosen from the groups in
`WorldPercussion 20200905.sfz`; p04/p05 are two takes of the same low bongo (sfz `Bongo low (low
velocity)`, seq_position 2 and 1) used as a round robin.

| Pad | Note | Label | Source file | Output | Bytes |
| --- | --- | --- | --- | --- | --- |
| p00 | 53 | Clap | `samples/HandClap/01_03.flac` | `public/samples/world/p00.wav` | 27948 |
| p01 | 54 | Cajon flamenco 1 | `samples/CajonFlamenco/101.flac` | `public/samples/world/p01.wav` | 34244 |
| p02 | 55 | Cajon flamenco 3 | `samples/CajonFlamenco/217.flac` | `public/samples/world/p02.wav` | 25742 |
| p03 | 56 | Bongo high | `samples/Bongos/1_01.flac` | `public/samples/world/p03.wav` | 60354 |
| p04 | 57 | Bongo low 1 | `samples/Bongos/2_01.flac` | `public/samples/world/p04.wav` | 45060 |
| p05 | 58 | Bongo low 2 | `samples/Bongos/2_06.flac` | `public/samples/world/p05.wav` | 46172 |
| p06 | 59 | Conga high | `samples/HighConga/v2_01_01.flac` | `public/samples/world/p06.wav` | 64336 |
| p07 | 60 | Conga low | `samples/LowConga/v3_01_01.flac` | `public/samples/world/p07.wav` | 63772 |
| p08 | 61 | Darbuka doom | `samples/Darbuka/doom_01_01.flac` | `public/samples/world/p08.wav` | 69452 |
| p09 | 62 | Darbuka tak | `samples/Darbuka/tak_02_01.flac` | `public/samples/world/p09.wav` | 50508 |
| p10 | 63 | Darbuka pa | `samples/Darbuka/pa_03_01.flac` | `public/samples/world/p10.wav` | 53516 |
| p11 | 64 | Claves | `samples/Claves/01.flac` | `public/samples/world/p11.wav` | 46286 |
| p12 | 65 | Castanets | `samples/Castanets/01.flac` | `public/samples/world/p12.wav` | 27146 |
| p13 | 66 | Maracas | `samples/Maracas/01_01.flac` | `public/samples/world/p13.wav` | 32796 |
| p14 | 67 | Tambourine | `samples/Tambourine/01_01.flac` | `public/samples/world/p14.wav` | 28862 |
| p15 | 68 | Egg shaker | `samples/EggShaker/slow_01.wav` | `public/samples/world/p15.wav` | 12186 |

Byte totals: `beat` 562120 bytes (16 files), `acoustic` 732930 bytes (16 files), `world` 688380
bytes (16 files); all kits 1983430 bytes, under the 4 MiB (4194304 byte) limit.

## Notes

- CC0 sources need no attribution; provenance is recorded here so the claim is auditable.
- `freepats/world-percussion` ships no cowbell or standalone shaker; the `world` kit's shaker role
  is covered by the maracas (p13) and egg shaker (p15) pads.
- `@teropa/drumkit` code is MIT; its npm tarball carries no LICENSE file, so the upstream copyright
  line is quoted in `THIRD-PARTY-NOTICES.md` and the version is pinned to 1.1.0. The README states the
  samples are from freesound.org (DWSD's Deep House Drum kit under Creative Commons Attribution, plus
  two CC0 sources); the full attribution is recorded in `THIRD-PARTY-NOTICES.md`.
- Owner waiver recorded in `.scratch/fm1-web-v2/tree.md` D2: the `acoustic` kit pads 0-12 are the
  13 `@teropa/drumkit` samples from Freesound (DWSD's Deep House Drum kit, CC-BY 3.0; two CC0
  sources) with full attribution in `THIRD-PARTY-NOTICES.md`. No other Freesound sources are used;
  new sources remain limited to CC0, CC-BY 4.0 or MIT.
- Sources excluded on licence grounds: Freesound (login required, per-sound licences) except the
  waived `acoustic` pads 0-12 above, TidalCycles Dirt-Samples 808/909 (no licence file), magazine
  "free for personal use" packs (no redistribution grant).
