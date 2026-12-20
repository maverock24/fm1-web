# Third-party notices

## @teropa/drumkit v1.1.0 (MIT)

- Package: `@teropa/drumkit@1.1.0` from the npm registry, repository
  https://github.com/teropa/drumkit
- Licence: MIT (declared as `"license": "MIT"` in the npm package's
  `package.json`; the npm tarball contains no LICENSE file)
- Upstream author line from the package metadata:
  > "author": "Tero Parviainen <tero@teropa.info>"
- The upstream README states "Code is MIT licensed." It also records the
  sample provenance: "Samples are from freesound.org: DWDS'S Deep House Drum
  kit, licensed under Creative Commons Attribution; Stomachache's Analog
  Cymbal, license under Creative Commons 0; Karman Lyne's 808 toms, license
  under Creative Commons 0."
- Used by the `acoustic` sampled kit (S6).

### Sample provenance for @teropa/drumkit 1.1.0

The package's code licence is MIT; its 13 MP3 samples come from freesound.org. The upstream README
says, verbatim: "Samples are from freesound.org: DWDS'S Deep House Drum kit, licensed under Creative
Commons Attribution; Stomachache's Analog Cymbal, license under Creative Commons 0; Karman Lyne's
808 toms, license under Creative Commons 0." The README does not state a CC-BY version; the sound
pages in the linked freesound pack (checked 2026-12-20) link to CC-BY 3.0. The package does not map
individual files to individual sound pages, so all 13 MP3s carry this attribution:

- DWSD's Deep House Drum kit - author DWSD - source: freesound.org
  https://freesound.org/people/DWSD/packs/11575/ via `@teropa/drumkit` 1.1.0 - licence: Creative
  Commons Attribution 3.0 Unported (CC-BY 3.0) (README: "Creative Commons Attribution", version
  not stated upstream; the linked sound pages show CC-BY 3.0),
  https://creativecommons.org/licenses/by/3.0/
- Stomachache's Analog Cymbal - author stomachache - source:
  https://freesound.org/people/stomachache/sounds/140153/ via `@teropa/drumkit` 1.1.0 - licence:
  CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/
- Karman Lyne's 808 toms - author Karman_Lyne - source:
  https://freesound.org/people/Karman_Lyne/sounds/520168/ via `@teropa/drumkit` 1.1.0 - licence:
  CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/
- Changes made in this repository: converted to mono 44.1 kHz 16-bit WAV, leading silence
  trimmed and a 10 ms fade out applied (`scripts/build-samples.mjs`).

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## FreePats Synthesizer Percussion (CC0 1.0 Universal)

- Source: https://github.com/freepats/synthesizer-percussion
- Version in the clone: 2022-07-18 (README)
- Licence: CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/
  The clone's `LICENSE` file contains "CC0 1.0 Universal".
- Author (from README): Roberto <roberto@zenvoid.org>
- Used by the `beat` sampled kit (`public/samples/beat/p00.wav` through
  `p15.wav`).

## FreePats World and Rare Percussion (CC0 1.0 Universal)

- Source: https://github.com/freepats/world-percussion (branch `2020-09-05`)
- Licence: CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/
  The clone's `LICENSE.txt` file contains "CC0 1.0 Universal".
- Used by the `world` sampled kit and by the three clap pads (`p13`-`p15`) of the
  `acoustic` kit.

## Note on CC0 sources

CC0 1.0 Universal is a public-domain dedication and requires no attribution.
The FreePats provenance entries above are recorded so the source and licence
of every sample under `public/samples/` stay auditable.
