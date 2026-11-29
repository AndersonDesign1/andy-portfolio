# Deploying apps/web to Cloudflare

Vercel stays the default. Nothing here changes the Vercel build: the Cloudflare
adapter is only loaded when `DEPLOY_TARGET=cloudflare` is set at build time
(see `astro.config.mjs`). `wrangler.jsonc` is ignored by Vercel.

## What gets deployed

A **Cloudflare Worker with Static Assets** (not Pages). Prerendered pages and
`/_astro/*` are served as static assets; the on-demand routes (`/api/*`,
`/callback`, `/ai/s/[id]`, Astro actions) run in the Worker.

## Dashboard setup (Workers & Pages > Create > Import a repository)

| Setting | Value |
| --- | --- |
| Repository | `AndersonDesign1/andy-portfolio` |
| Production branch | `master` (or `cloudflare-migration` until merged) |
| Root directory | `apps/web` |
| Build command | `cd ../.. && bun install --frozen-lockfile && cd apps/web && DEPLOY_TARGET=cloudflare bun run build` |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` |
| Worker name | `andy-portfolio` (must match `name` in `wrangler.jsonc`) |

**Build variables** (Settings > Build > Variables and secrets):

- `BUN_VERSION` = `1.4.0`
- `NODE_VERSION` = `22`
- `DEPLOY_TARGET` = `cloudflare` (already in the build command; harmless to set too)

**Runtime variables / secrets** (Worker > Settings > Variables and Secrets;
add as *Secret* for anything sensitive). Copy the values from the Vercel
project, names only listed here:

- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN`
- `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CONTACT_EMAIL`
- `DATABASE_URL` (Neon Postgres: shared /ai chats + tutor budget)
- `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`, `OPENROUTER_API_KEY`

`nodejs_compat` (set in `wrangler.jsonc`) makes these readable via
`process.env`, which is what `src/lib/env.ts` uses.

**KV:** none. `@astrojs/cloudflare` would normally provision a `SESSION` KV
namespace for Astro sessions; `session: false` (Cloudflare build only) turns
that off because the site doesn't use sessions. The generated worker config
has no KV bindings. Don't add KV here without checking the account's KV
quota.

## Custom domain

Worker > Settings > Domains & Routes > Add > Custom domain:
`www.andersonjoseph.com` and `andersonjoseph.com`. This needs the domain's DNS
on Cloudflare (or move the nameservers there). Add a redirect rule
apex -> `www` if you want to keep the current canonical host.

After moving the domain, update any callback URLs that point at the old host
(Spotify redirect URI `/api/spotify/callback`, the Resend inbound webhook
`/api/webhook/email`) only if the host changes; same host = no change.

## Local check

```sh
DEPLOY_TARGET=cloudflare bun run build
bunx wrangler dev          # serves dist/ on workerd at http://localhost:8787
bunx wrangler deploy --dry-run   # bundle size (~1.8 MB gzip)
```

## Differences from Vercel

- **OG images (`/api/og`)**: `@vercel/og` can't load in workerd (it fetches
  its bundled font at module scope), so the Cloudflare build aliases it to
  `workers-og`, which has the same `ImageResponse` API. Layout is identical;
  the default font differs (Bitter instead of Geist).
- **Vercel Analytics / Speed Insights**: not rendered on the Cloudflare build.
  Turn on Cloudflare Web Analytics in the dashboard instead if wanted.
- **BotID / Vercel bot protection**: the `vercel.json` rewrites to
  `api.vercel.com/bot-protection` don't apply. The BotID client is already
  disabled in this repo, so the contact form relies on its honeypot on both
  hosts.
- **CPU limits**: the free Workers plan allows 10 ms CPU per request. OG image
  rendering and the AI tutor routes will exceed that; use Workers Paid if
  those must be reliable.
- **Images**: optimised with sharp at build time (`imageService: "compile"`),
  no Cloudflare Images binding needed.
- **Trailing slashes**: `assets.html_handling = "drop-trailing-slash"` keeps
  `/about` (not `/about/`) as on Vercel.

## Moving back to Vercel

Nothing to undo: the Vercel project keeps building with `vercel()` because it
never sets `DEPLOY_TARGET`.
