# Deploy

FM-1 ships as a static SPA on Netlify, built from GitHub `maverock24/fm1-web`.

| Item | Value |
| --- | --- |
| GitHub repo | https://github.com/maverock24/fm1-web (public, branch `main`) |
| Netlify site | `fm1-web` |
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

The first production deploy validated the `netlify.toml` syntax on Netlify's
side:

- SPA fallback: `[[redirects]] from = "/*" to = "/index.html" status = 200`.
  A deep path such as `/foo/bar` returns `200` with the app HTML, not a 404 or
  a 301.
- `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`.
- `Cache-Control: public, max-age=0, must-revalidate` on `/index.html`.
- Security headers on `/*`: `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`.
- `[build]` uses `npm run build` with publish dir `dist`; the deploy still
  passes `--dir=dist` so the local build that `npm run check` gated is what
  gets uploaded.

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
4. Check response headers on the hashed bundle under `/assets/*.js`:
   `Cache-Control: public, max-age=31536000, immutable`.

## Re-deploying after a change

Commit on `main`, then:

```bash
timeout 600 npm run deploy
```

The script re-runs the gate and the build, pushes `main` to GitHub, and
uploads `dist/` to production with the new short SHA as the deploy message. To
confirm the deploy went out, open the production URL and check the `Cache-Control`
on `/index.html` (it must not be cached) and that the new bundle hash is served.
