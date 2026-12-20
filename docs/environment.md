# This machine

Facts about the host this repo runs on, each verified this session. Read this
before concluding the code is broken.

## No audio device

There is no usable audio output. A browser can decode and report playback with
nothing audible, so "I hear nothing" is never proof of a defect. Judge audio by
asserting numbers: peak, RMS, spectral bins, exact sample positions. Playwright
uses `OfflineAudioContext`, which renders without an output device.

## Network

`curl` and `wget` are blocked. The npm registry, `npm ci` and `npm view` work.
For a web page, use `searxng`/`web_url_read`, not `curl` (see below).

## Toolchain

| Tool | Fact |
| --- | --- |
| Node | `v24.23.0` (nvm), strips TS types natively |
| npm | `11.21.3` |
| `gh` | `/usr/bin/gh` 2.46.0, authenticated as `maverock24` (scopes `gist, read:org, repo, workflow`) |
| `gh` second account | `David-X-Kahle_qdx` exists with an invalid token; do not rely on a bare auto-pick |
| Netlify credentials | stored in `~/.config/netlify/config.json` (mode 600); a token is present |
| Netlify binary | no global `netlify`; use `npx --yes netlify-cli` |
| Playwright browsers | `~/.cache/ms-playwright` holds `chromium-1208` and `chromium-1260` (plus headless shells and ffmpeg); this repo pins `@playwright/test` 1.66.1 matching 1260, no download needed |

## Sample tooling probe

Probed 2026-12-20 (rerun in S24, same result as S1):

| Tool / route | Result |
| --- | --- |
| `7z`, `7za`, `7zr` | absent |
| `bsdtar` | absent |
| Python `py7zr` | absent (`ModuleNotFoundError: No module named 'py7zr'`) |
| `unzip` | `/usr/bin/unzip` |
| `ffmpeg` | `/usr/bin/ffmpeg` |
| `flac` | `/usr/bin/flac` |
| FreePats Git repos | `git clone` works (the sampled kits were built from these clones) |
| `@teropa/drumkit@1.1.0` | `npm pack` works |

Consequence: the `.7z` release archives are not used. `scripts/build-samples.mjs`
fetches the FreePats Git clones and the npm tarball, then converts with the host
`ffmpeg`. Details in `SAMPLES.md`.

## Git hooks

The repo carries its hooks in `.githooks/`. Enable them per clone:

```bash
git config core.hooksPath .githooks
```

`pre-commit` refuses a commit while a new source file under `src`, `e2e` or
`scripts` is untracked, naming it, and then runs `npm run check` for any commit
that stages source. Bypass with `SKIP_GATE=1` or `git commit --no-verify` when
you mean it.

## Port 5173 and Playwright

`playwright.config.ts` sets `reuseExistingServer: false`, so a spec starts its
own `npm run dev` on port 5173 and fails if the port is busy instead of testing
another checkout. Check with:

```bash
ss -ltnp | grep 5173
```

## How to talk to the deployed site

`curl` and `wget` are blocked. To read the deployed Netlify site, use the
`searxng` / `web_url_read` tools, never `curl`. Deploy with
`npx --yes netlify-cli` using the stored credentials.
