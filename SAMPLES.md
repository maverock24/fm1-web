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

## Notes

- CC0 sources need no attribution; provenance is recorded here so the claim is auditable.
- `@teropa/drumkit` is MIT; its npm tarball carries no LICENSE file, so the upstream copyright line
  is quoted in `THIRD-PARTY-NOTICES.md` and the version is pinned to 1.1.0.
- Sources excluded on licence grounds: Freesound (login required, per-sound licences), TidalCycles
  Dirt-Samples 808/909 (no licence file), magazine "free for personal use" packs (no redistribution
  grant).
