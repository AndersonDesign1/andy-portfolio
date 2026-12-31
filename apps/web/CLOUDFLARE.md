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

- `BUN_VERSION` = `1.4.5`
- `NODE_VERSION` = `22`
- `DEPLOY_TARGET` = `cloudflare` (already in the build command; harmless to set too)

**Runtime variables / secrets** (Worker > Settings > Variables and Secrets; add as _Secret_ for anything sensitive). Copy the values from the Vercel project, names only listed here:

- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN`
- `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CONTACT_EMAIL`
- `DATABASE_URL` (Neon Postgres: shared /ai chats + tutor budget)
- `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`, `OPENROUTER_API_KEY`

The giveaway uses `RESEND_API_KEY` and `CONTACT_EMAIL` too, and reaches its database through Hyperdrive (below). Its forms' spam check needs `TURNSTILE_SECRET_KEY`, the secret of the Turnstile widget whose public key is in `src/data/giveaway.ts`; without it the forms refuse every entry.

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

## Giveaway database (Hyperdrive)

The giveaway's entries live in their own Neon project, `portfolio-giveaway`, apart from the AI chat's database. Graft keeps them there, in its `data_records` table, and only the functions in `packages/giveaway` read or write them. The site calls those functions in its own process, so no address on the web lists entries. The Worker reaches the database through a Hyperdrive binding named `GIVEAWAY_DB`, with Graft's `createHyperdriveDb`.

|                 | Hyperdrive configuration     | Neon branch |
| --------------- | ---------------------------- | ----------- |
| Live site       | `portfolio-giveaway`         | `main`      |
| Branch previews | `portfolio-giveaway-preview` | `preview`   |

- Make each configuration from Neon's **unpooled** connection string, with **caching off**: a cached read would hide an entry that was just confirmed.
- The ids go in `wrangler.jsonc`, under `hyperdrive` and `previews.hyperdrive`. They aren't secret; the connection strings are. Previews also need `RESEND_API_KEY` and `TURNSTILE_SECRET_KEY` before the form can take an entry, because the entry only counts once its email is opened.
- Without a binding, the code connects straight to `GIVEAWAY_DATABASE_URL` if that's set (local work, or another host).
- The tables: in `packages/giveaway`, run `bun run db:migrate` with `DATABASE_URL` set to the branch's own address, then `db/entries.sql` and `db/sign-in.sql` as the database owner. All of it is safe to run again.

### The dashboard's sign-in

`/giveaway/admin` opens with a one-time link emailed to `CONTACT_EMAIL`, the only address that can sign in; without that setting nobody can. Better Auth (`src/lib/giveaway/auth.ts`) sends the link and keeps the session, and Graft Auth checks the token it signs and gives the functions their owner. Better Auth's own addresses aren't public.

- It needs `BETTER_AUTH_SECRET`, 32 random characters or more (`openssl rand -base64 32`), a different one for the live Worker and for previews. If it ever changes, empty `giveaway_auth_session` and `giveaway_auth_jwks`: they were made with the old one.
- A wrong address is refused on the page. After the third wrong try a visitor waits a minute, then 5, 15, an hour, and a day.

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

## Media and email

- **Media:** case study clips live in the `andy-portfolio-media` R2 bucket as `<study>/hero-v1.webm`, served from `https://media.andersonjoseph.com`. `PUBLIC_MEDIA_URL` is set for production and preview builds. A Cache Rule on that host caches clips at the edge for 30 days (errors aren't cached) and tells browsers to keep them for 4 hours, since dashboard uploads set no cache header.
- **Contact email:** a first message sends two emails through Resend from `contact@andersonjoseph.com`: mine, and a short "I've seen your message" note to the sender. Sends are limited per IP address (3 a minute, 10 an hour) and the note to the sender goes at most once an hour per address, using the same database as the AI chat's limits.
