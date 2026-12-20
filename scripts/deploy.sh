#!/usr/bin/env bash
# Deploy FM-1 to production.
#
# Gate, build, make sure the GitHub repo exists with main pushed, make sure the
# Netlify site is created and linked, then deploy dist/ to production. Uses the
# stored Netlify credentials (~/.config/netlify/config.json) and the active gh
# account (maverock24). No token is ever printed.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

step() { printf '\n==> %s\n' "$1"; }

step 'Gate: npm run check'
timeout 240 npm run check

step 'Build: npm run build'
timeout 180 npm run build

if git remote get-url origin >/dev/null 2>&1; then
  step 'GitHub: pushing main to origin'
  timeout 120 git push origin main
else
  step 'GitHub: creating maverock24/fm1-web and pushing main'
  timeout 120 gh repo create maverock24/fm1-web --public --source=. --push
fi

# `netlify status` exits 1 while the folder is not linked yet, which is the
# normal state before the first deploy; keep going and let deploy fail loudly.
step 'Netlify: account status'
timeout 120 npx --yes netlify-cli status </dev/null || true

if [ ! -f .netlify/state.json ]; then
  step 'Netlify: creating or linking the fm1-web site'
  help_out="$(timeout 60 npx --yes netlify-cli sites:create --help 2>&1)"
  create_args=()
  if grep -q -- '--name' <<<"$help_out"; then
    create_args+=(--name fm1-web)
  fi
  if [ -n "${NETLIFY_ACCOUNT_SLUG:-}" ] &&
    grep -q -- '--account-slug' <<<"$help_out"; then
    create_args+=(--account-slug "$NETLIFY_ACCOUNT_SLUG")
  fi

  sites_json="$(timeout 60 npx --yes netlify-cli sites:list --json </dev/null 2>/dev/null || true)"
  if grep -Eq '"name": *"fm1-web"' <<<"$sites_json"; then
    step 'Netlify: fm1-web already exists, linking it'
    timeout 120 npx --yes netlify-cli link --name fm1-web </dev/null
  elif ! timeout 120 npx --yes netlify-cli sites:create "${create_args[@]}" </dev/null; then
    step 'Netlify: sites:create failed, linking the existing fm1-web site'
    timeout 120 npx --yes netlify-cli link --name fm1-web </dev/null
  fi
fi

if [ ! -f .netlify/state.json ]; then
  printf 'deploy: .netlify/state.json is still missing; cannot deploy.\n' >&2
  exit 1
fi

short_sha="$(git rev-parse --short HEAD)"
deploy_log="$(mktemp)"
trap 'rm -f "$deploy_log"' EXIT

step "Netlify: production deploy of dist ($short_sha)"
timeout 300 npx --yes netlify-cli deploy --prod --dir=dist \
  --message "$short_sha" 2>&1 | tee "$deploy_log"

plain_log="$(sed -E $'s/\x1b\\[[0-9;]*m//g' "$deploy_log")"
site_id="$(sed -n 's/.*"siteId": *"\([^"]*\)".*/\1/p' .netlify/state.json)"
prod_url="$(grep -Eo 'Production URL: <[^>]+>' <<<"$plain_log" | tail -1 |
  sed -E 's/^Production URL: <(.*)>$/\1/' || true)"

printf '\n'
if [ -n "$site_id" ]; then printf 'Netlify site ID: %s\n' "$site_id"; fi
if [ -n "$prod_url" ]; then printf 'Production URL: %s\n' "$prod_url"; fi
