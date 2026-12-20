# Deploy

FM-1 ships as a static SPA on Netlify, built from GitHub `maverock24/fm1-web`.

| Item | Value |
| --- | --- |
| GitHub repo | https://github.com/maverock24/fm1-web (public, branch `main`) |
| Netlify site | `fm1-web` (team Hopi), admin https://app.netlify.com/projects/fm1-web |
| Production URL | https://fm1-web.netlify.app |

## One command

```bash
timeout 600 npm run deploy
```

`npm run deploy` runs `bash scripts/deploy.sh`, which does, in order:

```bash
timeout 240 npm run check
timeout 180 npm run build

# first run only: create the GitHub repo and push main
timeout 120 gh repo create maverock24/fm1-web --public --source=. --push
# later runs
timeout 120 git push origin main

# who am I (exits 1 while the folder is unlinked, so its failure is tolerated)
timeout 120 npx --yes netlify-cli status

# first run only: no .netlify/state.json yet
timeout 60 npx --yes netlify-cli sites:create --help
timeout 60 npx --yes netlify-cli sites:list --json
timeout 120 npx --yes netlify-cli sites:create --name fm1-web
timeout 120 npx --yes netlify-cli link --name fm1-web

timeout 300 npx --yes netlify-cli deploy --prod --dir=dist --message "$(git rev-parse --short HEAD)"
```

Credentials come from the machine, not the script: the `gh` login for
`maverock24` and the stored Netlify token in `~/.config/netlify/config.json`.
There is no global `netlify` binary on this host, so the script uses
`npx --yes netlify-cli` (27.31.0). The script never prints tokens.

`--account-slug` is only passed when `NETLIFY_ACCOUNT_SLUG` is set; with a
single Netlify team (27.31.0) `sites:create` resolves the team itself.

## What the first deploy confirmed about `netlify.toml`

The first production deploy (2026-12-20, commit `4678b64`) created the site
with `sites:create --name fm1-web`, linked `.netlify/state.json`, and validated
the `netlify.toml` syntax on Netlify's side. Measured with headless Chromium
from `/tmp`, not curl (blocked on this host):

- `[build]` `command = "npm run build"` ran during `netlify deploy` before
  upload; the publish dir `dist` and `--dir=dist` hold the same build that
  `npm run check` gated.
- SPA fallback: `[[redirects]] from = "/*" to = "/index.html" status = 200`
  is active. `GET /foo/bar` returned `200` and rendered the `FM-1` heading and
  all 27 keys, not a 404 or a 301.
- `Cache-Control: public,max-age=31536000,immutable` on hashed assets
  (`/assets/index-CLGsx1gs.js`, `/assets/index-CXX40L4w.css`).
- `Cache-Control: public,max-age=0,must-revalidate` on `/` and `/index.html`.
- Security headers on `/`, `/index.html`, `/foo/bar` and `/assets/*`:
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`. No
  `Content-Security-Policy` header is set because `netlify.toml` defines none.

## v2 production deploy (S25, 2026-12-20)

Deployed from `main` at `8efb803` (deploy message `8efb803`, deploy ID
`6b27c98d586ef003fe68ce98`, 53 files). Checked live with headless Chromium
(Playwright, no curl/wget):

- `https://fm1-web.netlify.app` returned 200, heading `FM-1`, 27 keys in FM
  mode; `/foo/bar` returned 200 (SPA rewrite).
- `/` headers: `Cache-Control: public,max-age=0,must-revalidate`,
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`.
- `/samples/beat/p00.wav` returned 200, `Content-Type: audio/x-wav`,
  `Cache-Control: public,max-age=604800` (Netlify strips the space), 20028
  bytes. This is the first deploy to carry the S24 `/samples/*` rule.
- KIT page via the SELECT encoder: active kit `FM Electro` (FM), 16 pads;
  KNOB2 toggled `data-kit-on` to `true` and the `.fm1-pad-grid` rendered 16
  `.fm1-pad` elements.
- Tablet targets: 14 `.fm1-button` at minimum 46x44 px and 7
  `.fm1-encoder-dial` at 44x44 px at both 768x1024 and 1024x768;
  `scrollWidth == innerWidth` (768/768, 1024/1024).
- Mic panel: headless Chromium exposes `getUserMedia`, so it rendered the
  Record button (`data-mic="idle"`) rather than the unsupported text. The
  Record button measures 103x21 px, outside the 44 px rule that covers the
  `.fm1-button` controls and encoder dials.

## Verifying a deploy

`curl` and `wget` are blocked on this host (`docs/environment.md`). Use a
browser or the `web_url_read` tool, or a one-off Playwright script:

1. Open https://fm1-web.netlify.app. The page shows the `FM-1` heading and the
   27 keys (F3 to G5, `data-note="53"` to `data-note="79"`).
2. Open a deep path, https://fm1-web.netlify.app/foo/bar. It must return HTTP
   200 and render the app (SPA rewrite).
3. Check response headers on `/`: `X-Frame-Options: DENY`,
   `X-Content-Type-Options: nosniff`,
   `Referrer-Policy: strict-origin-when-cross-origin`, and
   `Cache-Control: public, max-age=0, must-revalidate` on `/index.html`.
4. Check response headers on the hashed bundle under `/assets/*.js` and
   `/assets/*.css`: `Cache-Control: public, max-age=31536000, immutable`.
5. Check a sample asset, e.g. https://fm1-web.netlify.app/samples/beat/p00.wav:
   it returns `200` with `Cache-Control: public, max-age=604800` (rule added in
   S24) and a WAV `Content-Type` set by Netlify from the `.wav` extension. The
   security headers from `/*` apply there too.
6. Open the KIT page: the active kit name, the six drum kits, the 4x4 pad grid
   and the mic record panel (honest unsupported state on browsers without
   `getUserMedia`). On a tablet the touch targets are at least 44 px.

## Re-deploying after a change

Commit on `main`, then:

```bash
timeout 600 npm run deploy
```

The script re-runs the gate and the build, pushes `main` to GitHub, and
uploads `dist/` to production with the new short SHA as the deploy message. To
confirm the deploy went out, open the production URL and check the `Cache-Control`
on `/index.html` (it must not be cached) and that the new bundle hash is served.
`netlify.toml` header rules only take effect on a fresh deploy: after editing it,
re-deploy and check `/samples/*` serves `Cache-Control: public, max-age=604800`
while `/assets/*` stays immutable and the SPA rewrite and security headers
remain intact.
