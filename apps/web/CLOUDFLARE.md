# Deploying apps/web to Cloudflare

Vercel stays the default. Nothing here changes the Vercel build: the Cloudflare adapter is only loaded when `DEPLOY_TARGET=cloudflare` is set at build time (see `astro.config.mjs`). `wrangler.jsonc` is ignored by Vercel.

## What gets deployed

A **Cloudflare Worker with Static Assets** (not Pages). Prerendered pages and `/_astro/*` are served as static assets; the on-demand routes (`/api/*`, `/callback`, `/ai/s/[id]`, Astro actions) run in the Worker.

## Dashboard setup (Workers & Pages > Create > Import a repository)

| Setting | Value |
| --- | --- |
| Repository | `AndersonDesign1/andy-portfolio` |
| Production branch | `master` |
| Root directory | `apps/web` |
| Build command | `cd ../.. && bun install --frozen-lockfile && cd apps/web && DEPLOY_TARGET=cloudflare bun run build` |
| Deploy command | `npx wrangler deploy` |
| Preview builds | On (Settings > Build > Branch control), so each branch gets a preview link on its PR |
| Preview command | `npx wrangler preview` (Worker Previews) or `npx wrangler versions upload` (version URL) |
| Worker name | `andy-portfolio` (must match `name` in `wrangler.jsonc`) |

**Build variables** (Settings > Build > Variables and secrets):

- `BUN_VERSION` = `1.4.0`
- `NODE_VERSION` = `22`
- `DEPLOY_TARGET` = `cloudflare` (already in the build command; harmless to set too)

**Runtime variables / secrets** (Worker > Settings > Variables and Secrets; add as _Secret_ for anything sensitive). Copy the values from the Vercel project, names only listed here:

- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN`
- `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CONTACT_EMAIL`
- `DATABASE_URL` (Neon Postgres: shared /ai chats + tutor budget)
- `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`, `OPENROUTER_API_KEY`

`nodejs_compat` (set in `wrangler.jsonc`) makes these readable via `process.env`, which is what `src/lib/env.ts` uses.

**Previews have their own secrets.** Branch previews (Worker Previews, built with `npx wrangler preview`) do not inherit production variables or secrets. Without them the preview still works, but the contact chat falls back to plain replies, voice notes aren't tidied or transcribed, and Spotify stays hidden. To give previews the same keys:

1. Worker > Settings > Variables and Secrets, switch the toggle to **Previews Base**, import from production and re-enter each secret's value. New previews start from this.
2. Base changes don't reach previews that already exist, so set them on the open branch preview too, for example `npx wrangler preview secret put NEON_AI_GATEWAY_TOKEN --name redesign-round-three`, then push again.

The AI features need `DATABASE_URL`, `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN` and `OPENROUTER_API_KEY`. Add the Resend keys only if previews should really send contact messages.

**KV:** none. `@astrojs/cloudflare` would normally provision a `SESSION` KV namespace for Astro sessions; `session: false` (Cloudflare build only) turns that off because the site doesn't use sessions. The generated worker config has no KV bindings. Don't add KV here without checking the account's KV quota.

## Custom domain

Worker > Settings > Domains & Routes > Add > Custom domain: `www.andersonjoseph.com` and `andersonjoseph.com`. This needs the domain's DNS on Cloudflare (or move the nameservers there). Add a redirect rule apex -> `www` if you want to keep the current canonical host.

After moving the domain, update any callback URLs that point at the old host (Spotify redirect URI `/api/spotify/callback`, the Resend inbound webhook `/api/webhook/email`) only if the host changes; same host = no change.

## Local check

```sh
DEPLOY_TARGET=cloudflare bun run build
bunx wrangler dev          # serves dist/ on workerd at http://localhost:8787
bunx wrangler deploy --dry-run   # bundle size (~1.8 MB gzip)
```

## Differences from Vercel

- **OG images (`/api/og`)**: `@vercel/og` can't load in workerd (it fetches its bundled font at module scope), so the Cloudflare build aliases it to `workers-og`, which has the same `ImageResponse` API. Layout is identical; the default font differs (Bitter instead of Geist).
- **Vercel Analytics / Speed Insights**: not rendered on the Cloudflare build. Turn on Cloudflare Web Analytics in the dashboard instead if wanted.
- **BotID / Vercel bot protection**: the `vercel.json` rewrites to `api.vercel.com/bot-protection` don't apply. The BotID client is already disabled in this repo, so the contact form relies on its honeypot on both hosts.
- **Plan**: Workers Paid. OG image rendering and the AI tutor routes use more than the free plan's 10 ms CPU per request; Paid has no such cap and a 10 MB Worker limit (this one is ~1.8 MB gzipped).
- **OG image caching**: on Vercel the `s-maxage` header let the CDN keep each `/api/og` image. On Workers the Worker runs in front of the cache, so every request renders the image again. That is fine on Paid; add a Cache API lookup in `src/pages/api/og.ts` later if it ever shows up in CPU time.
- **Images**: optimised with sharp at build time (`imageService: "compile"`), no Cloudflare Images binding needed.
- **Trailing slashes**: `assets.html_handling = "drop-trailing-slash"` keeps `/about` (not `/about/`) as on Vercel.

## File storage (R2)

Case study clips are the one thing stored outside the build: they live in the R2 bucket `andy-portfolio-media` and load from `PUBLIC_MEDIA_URL` (a custom domain on the bucket). That's a build-time variable, not a Worker binding, so the site still builds unchanged for Vercel. MEDIA.md covers uploading.

Nothing else writes files at runtime:

- `/api/transcribe` keeps the recorded clip in memory and sends it, base64, straight to the speech-to-text provider. Nothing is saved.
- Shared /ai chats (`/api/tutor/share`, `/ai/s/[id]`) are JSON rows in Neon Postgres (`DATABASE_URL`), not files.
- `/api/og` renders each image on request; nothing is stored.
- `/api/webhook/email` forwards mail through Resend; no attachments are kept.
- Images, the resume PDF and fonts are static files from `public/` and the build, served as Worker static assets.

## Moving back to Vercel

Nothing to undo: the Vercel project keeps building with `vercel()` because it never sets `DEPLOY_TARGET`.

## A shareable preview address

Branch previews can also live on your own domain, at `<branch>.preview.andersonjoseph.com` (this branch: `redesign-round-three.preview.andersonjoseph.com`). `wrangler.jsonc` lists `preview.andersonjoseph.com` as a preview-only custom domain (`enabled: false` keeps production traffic off it), so it's applied on the next production deploy. To turn it on now without deploying: Worker > Domains > Custom Domains and Routes > Add Domain, enter `preview.andersonjoseph.com`, and set **Enable for** to **Preview**. Cloudflare adds the wildcard DNS record and certificate; the certificate can take a little while after the first preview.

Preview builds add `noindex` to every page (the build sees `WORKERS_CI_BRANCH`), so shared links don't end up in search. Previews are public; put Cloudflare Access in front if they need a sign-in.

## Before the redesign goes live

The live site already runs on this Worker from `master`, so going live is a merge. Before merging:

1. **Media:** the case study clips are in `andy-portfolio-media` as `<study>/hero-v1.webm`, served from `https://media.andersonjoseph.com`. Make sure the build variable `PUBLIC_MEDIA_URL` is set for production builds, not only previews. The dashboard upload sets no cache header, so add a Cache Rule on `media.andersonjoseph.com` (cache everything, edge TTL a month) or the clips are fetched from R2 on every visit.
2. **Contact email:** the form now sends two emails per first message (mine, and a short "I've seen your message" note to the sender), both from `contact@andersonjoseph.com` through Resend. Production already has `RESEND_API_KEY` and `CONTACT_EMAIL`; check the Resend plan's daily limit covers twice the usual number of messages.
3. **Vercel:** the repo still has the Vercel GitHub app, which marks every commit failed ("Account is blocked"). It doesn't block the merge, but removing the project from Vercel (or the app from the repo) clears the red cross.
4. **Merge:** mark PR #63 ready for review and merge it into `master`. Workers Builds deploys `master` to `andersonjoseph.com`; the preview's `noindex` drops off by itself on `master`.
5. **After:** open the live site on a phone and a laptop, play one case study clip, and send one real message through the contact chat to check both emails arrive.
