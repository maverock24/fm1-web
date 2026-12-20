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
| `acoustic` | `@teropa/drumkit` v1.1.0 (13 one-shots, MIT code licence; attribution in `THIRD-PARTY-NOTICES.md`) + 3 claps from FreePats World and Rare Percussion | npm `@teropa/drumkit@1.1.0`; https://github.com/freepats/world-percussion (`--depth 1 --branch 2020-09-05`) | MIT; CC0 1.0 Universal | https://opensource.org/license/mit ; https://creativecommons.org/publicdomain/zero/1.0/ |
| `world` | FreePats World and Rare Percussion | https://github.com/freepats/world-percussion (`--depth 1 --branch 2020-09-05`) | CC0 1.0 Universal | https://creativecommons.org/publicdomain/zero/1.0/ |

## Commands used to fetch and build (`SAMPLE_SRC` defaults to `/tmp/fm1web-sample-src`)

```sh
timeout 180 git clone --depth 1 https://github.com/freepats/synthesizer-percussion /tmp/fm1web-sample-src/synthesizer-percussion
timeout 180 git clone --depth 1 --branch 2020-09-05 https://github.com/freepats/world-percussion /tmp/fm1web-sample-src/world-percussion
timeout 120 npm pack @teropa/drumkit@1.1.0   # extracted into /tmp/fm1web-sample-src/teropa
timeout 300 node scripts/build-samples.mjs --kit beat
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

Byte totals: `beat` 562120 bytes (16 files); all kits 562120 bytes, under the 4 MiB (4194304 byte)
limit.

## Notes

- CC0 sources need no attribution; provenance is recorded here so the claim is auditable.
- `@teropa/drumkit` is MIT; its npm tarball carries no LICENSE file, so the upstream copyright line
  is quoted in `THIRD-PARTY-NOTICES.md` and the version is pinned to 1.1.0.
- Sources excluded on licence grounds: Freesound (login required, per-sound licences), TidalCycles
  Dirt-Samples 808/909 (no licence file), magazine "free for personal use" packs (no redistribution
  grant).
