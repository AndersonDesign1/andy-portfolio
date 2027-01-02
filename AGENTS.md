# AGENTS.md

## Cursor Cloud specific instructions

Bun + Turbo monorepo (`andy-portfolio`), Astro-primary after cutover:

| App              | Path                | Dev port | Role                                                                                |
| ---------------- | ------------------- | -------- | ----------------------------------------------------------------------------------- |
| Web (primary)    | `apps/web`          | `3000`   | Astro 7 + React islands + `@astrojs/vercel` — live on Vercel                        |
| Web (archive)    | `apps/web-next`     | `3001`   | Next.js 16.4 — workspace, local only, same Graft CMS                                |
| Shared CMS       | `packages/content`  | —        | Graft schema + MDX for both apps                                                    |
| Giveaway entries | `packages/giveaway` | —        | A second Graft project, on Postgres: the entries and the functions that touch them  |
| Student tutor AI | `packages/ai-tutor` | —        | Prompts, Neon AI Gateway → OpenRouter fallback, Postgres spend caps. See its README |

### Package manager

Bun pinned to `bun@1.4.5` in root `package.json` (Cloud Agent / CI / Vercel should match). Startup update script runs `bun install`. Keep the text `bun.lock` in sync — Bun 1.3+ uses `bun.lock` (not `bun.lockb`); a stale/hand-patched lockfile breaks `--frozen-lockfile` and Vercel installs.

### Common commands

See root `package.json` / `turbo.json`: `bun dev`, `bun lint`, `bun format` / `ultracite fix`. No automated test suite. `bun dev` starts Astro (3000) and Next (3001).

App-scoped:

- Astro: `bun run --filter=@andy-portfolio/web dev|build|lint|typecheck`
- Next: `bun run --filter=@andy-portfolio/web-next dev|build|lint|typecheck`
- Graft: `bun run --filter=@andy-portfolio/content compile`

Astro typecheck uses `@astrojs/check` via `bun run --filter=@andy-portfolio/web typecheck` (or `cd apps/web && bun run typecheck`). Non-interactive; do not run bare `astro check` prompts that try to install deps.

### Astro app notes (`apps/web`)

- Ultracite **8.3.1** + **Oxlint 1.94** / **Oxfmt** (`apps/web/oxlint.config.ts`, `oxfmt.config.ts`) with `ultracite/oxlint/{core,astro,react}` plus `oxlint-plugin-react-doctor`. Lint/fix: `bun run --filter=@andy-portfolio/web lint` / `lint:fix` (aliases for `ultracite check` / `fix`). Next uses Biome.
- Oxlint TS configs need **Node ^20.19 or ≥22.18** on `PATH` (loading `oxlint.config.ts` / `oxfmt.config.ts`). If `node -v` is older (e.g. VM default 22.14), use nvm Node 22.23+ first: `export PATH="$(dirname "$(nvm which 22)"):$PATH"`.
- Prefetch is on (`prefetch.prefetchAll` + `defaultStrategy: "viewport"` in `apps/web/astro.config.mjs`). View transitions use `<ClientRouter />` in `base-layout.astro`. Do **not** `transition:persist` anything that wraps the page `<slot />`: persisted islands keep stale children across navigations. `src/scripts/site.ts` runs on `astro:page-load`, which keeps the header's active link correct after each navigation.
- **CMS is Graft (static).** Schema and MDX live in `packages/content`. Blog images under each app's `public/blog/<slug>/`. Projects / case studies use public-root paths. `graft compile` writes `packages/content/.graft/index.db` (gitignored). Dev and Vercel build run `bun run --filter=@andy-portfolio/content compile` then the app build. Graft’s SQLite FTS needs **Node ≥22.16** (`engines.node` stays `22.x` so Vercel does not jump to 24). Graft Studio (`graft studio`) can edit these files without a database since beta.11; its media library, approvals, branches and accounts still need Postgres. Neither is used here.
- **Before writing Graft code,** read `packages/content/AGENTS.md`. `graft agents` writes it, and it points at the docs installed with the packages. Open the repository at its root to get the `graft` MCP server: Claude Code, Cursor, VS Code and Codex each have a config there, and all of them run the CLI installed in `packages/content`. The database client, auth and the static index are import paths of `@usegraft/core` (`/db`, `/auth`, `/static`).
- **Site structure (round three redesign):** the header, footer, Ask pill, Spotify line and media slots are plain Astro components in `src/components/site/`, styled by `src/styles/site.css` (everything in `@layer components`, so Tailwind utilities on the blog / AI / giveaway pages still win). One script, `src/scripts/site.ts`, runs their behaviour on `astro:page-load` and cleans up on `astro:before-swap`. Featured work, the archive lines, work history and education live in `src/data/work.ts`. Case study copy lives in Graft (`story` on case studies, see `MEDIA.md` for the video slots). React is only used for the contact form, the AI pages and the giveaway's entry form.
- TypeScript stays on **6.0.x**: `@astrojs/check` doesn't support TS 7 yet.
- Contact uses Astro Actions (`src/actions/index.ts` → `sendEmail`). Same-origin CSRF applies; curl must send a matching `Origin`.
- **BotID (Astro ≠ Next):** client `initBotId` must protect `POST /_actions/sendEmail` (Astro Actions RPC), **not** `POST /contact` (that was Next Server Actions). `apps/web/vercel.json` must include the BotID challenge/proxy rewrites from the botid “Other Frameworks” docs. Do **not** recreate the BotID project for this — path + rewrites are enough.
- Email inbound webhook (`/api/webhook/email`) **requires** `RESEND_WEBHOOK_SECRET` and validates Svix `svix-id` / `svix-timestamp` / `svix-signature` (fail closed).
- Env: Spotify / Resend / BotID live on the Astro app. Graft needs no env. Copy secrets into **app** `.env` / `.env.local` (and root `.env.local`); restart after changes.
- **React 19.3 / Motion 14:** `react`/`react-dom` are on **19.3.x** and `motion` on **14.x** (deliberately accepted: together ~+13 KB gzip client JS vs 19.2 / 13.x, ~+13 KB home page). Client islands should still import `zod/mini` (see `components/contact-chat/use-voice-tidy.ts`), not full `zod`, which grew ~6.7 KB gzip in 4.6.
- Spotify/email Zod validation: `apps/web/src/lib/env.ts` (reads `import.meta.env` and `process.env`).
- **Spotify OAuth (refresh token mint):** visit `/api/spotify/authorize` → callback `/api/spotify/callback`. Legacy `/callback` redirects there. Spotify Developer Dashboard redirect URIs must match the **exact** origin (add **www** and apex if both exist): `https://www.andersonjoseph.com/api/spotify/callback`, `https://andersonjoseph.com/api/spotify/callback`, `http://127.0.0.1:3000/api/spotify/callback`. No need to delete/recreate the Spotify app — only add missing URIs and rotate `SPOTIFY_REFRESH_TOKEN` in Vercel after authorize.
- Blog freshness is **git push → Vercel rebuild**. There is no revalidate webhook.
- OG image route is `src/pages/api/og.ts` (`.tsx` endpoints are not registered by Astro — use `createElement` / `.ts`).
- **Giveaway** (`/giveaway`): the words, dates and conditions are a Graft document (`packages/content/content/giveaways/`), and the `LIVE` switch is in `src/data/giveaway.ts`. With `LIVE = false` the live site shows the ended page and refuses entries, while branch previews show it open. Pages are rendered on demand; entries go to their own Neon project (`portfolio-giveaway`) through Hyperdrive and the functions in `packages/giveaway`, never through `DATABASE_URL`. Never mount those functions, or an MCP endpoint for them, on a public route: `giveaway_list_entries` returns people's names and emails. `/giveaway/admin` is Anderson's private dashboard: Better Auth emails a link to `CONTACT_EMAIL` alone and Graft Auth turns its token into the actor (see `apps/web/CLOUDFLARE.md`). Result emails only go out from its Send button. `/giveaway/feedback` is still an ended stub.

### Next archive notes (`apps/web-next`)

Next is a **workspace** so `bun dev` / `bun lint` / `bun build` include it. It is **not deployed** — Vercel Root Directory stays `apps/web`.

- Next **16.4.6** with `cacheComponents: true` and `partialPrefetching: true`.
- Blog / projects / case studies read the shared Graft index (`@usegraft/sdk-next`, `MdxBody` for post bodies).
- Nested `biome.jsonc` is **`"root": true`**. `root: false` walks up to the repo Biome config, whose `!!apps/web-next/**` force-ignore then lints zero files. Root Biome still **force-ignores** `!!apps/web-next/**` so `bun run format` does not rewrite the archive. Align `@biomejs/biome` with root **2.6.8**.

### Env / egress gotchas

- Resend from this Cloud Agent network may be Cloudflare-blocked (HTTP 1010); validate contact email from a Vercel preview if local submit fails.
- Spotify idle `{isPlaying:false}` is valid.
- Astro React islands are separate trees: any island using Motion `m.*` must wrap with `MotionRoot` (`apps/web/src/components/motion-root.tsx`). (AppShell is gone: the site chrome is plain Astro now.)
- After file edits in `apps/web`, `apps/web/.cursor/hooks.json` `afterFileEdit` runs `bun run fix` (`ultracite fix`). Commit autofixes or CI lint fails. **This is the only hooks file in the repo** — do not add a root or web-next Ultracite hook (`bun x ultracite` cannot resolve web’s Oxlint stack). Next lint is `biome check`.
- `apps/web/CLAUDE.md` is a **symlink** to `AGENTS.md` (git mode 120000). Windows checkouts without `core.symlinks` materialize it as a text file containing the literal string `AGENTS.md`; formatting it appends a newline and rewrites the symlink target to `AGENTS.md\n`, breaking it on macOS/Linux/CI. It is listed in `ignorePatterns` in `apps/web/oxfmt.config.ts` — do not remove that entry. Before the entry existed, the format phase failed, and because `ultracite check` aborts before linting, **oxlint and all anti-slop rules were silently skipped** by `bun run lint`.
- Astro `glob()` loader `base` must be a path **relative to `apps/web`** (see `src/content.config.ts`). An absolute Windows path (`C:\...`) fails `astro check`/`build` with "The URL must be of scheme file", because Astro resolves `base` with `new URL()`.
- Line endings are pinned to LF by the root `.gitattributes` (`* text=auto eol=lf`). Oxfmt treats CRLF as a format error, so a Windows checkout with `core.autocrlf=true` fails lint on every file. Set `git config core.autocrlf false` locally.

### Anti-slop coverage

All 18 upstream rules are enabled at `error`. The list lives in one place, `tools/oxlint/anti-slop.shared.mts`, and every workspace below imports it. All are wired into `bun run lint` (turbo):

| Workspace           | Config              | Rules                                                |
| ------------------- | ------------------- | ---------------------------------------------------- |
| `apps/web`          | `oxlint.config.ts`  | Full Ultracite Oxlint stack + `antiSlopRules`        |
| `packages/ai-tutor` | `oxlint.config.mts` | `antiSlopOnlyConfig` (anti-slop only; Biome formats) |
| `packages/content`  | `oxlint.config.mts` | `antiSlopOnlyConfig`                                 |

`apps/web-next` is **not** covered (Biome only). A dry run found 179 findings there, 161 of them autofixable spacing.

`require-readable-spacing` autofixes blank lines; run `lint:fix` in the workspace. Fix other findings at the source (parse at the boundary with zod, discriminate on `type`, `flatMap` instead of `filter().map()`); do not add casts or suppress rules.

`tools/oxlint/anti-slop/` is vendored byte-identical from upstream and stays unlinted and unformatted. `UPSTREAM.md` records the commit (`13909c9`). To update, stage the new upstream copy in a temp dir, diff it, then replace and keep the local `package.json`. Upstream is tested against `oxlint` / `@oxlint/plugins` **1.78.0**, the version pinned here.

### Biome (root / packages / tools)

Root Biome presets live under **`ultracite/biome/*`** only and need **Biome >= 2.5**. Root is on **2.6.8**; do not downgrade below 2.5.

`ultracite` is a **root devDependency** solely so these `extends` resolve — it is not otherwise used at the root.

Scope: root `biome.jsonc` force-ignores three trees. The extended Ultracite preset already includes `**`, and since Biome 2.2 a folder is ignored without a trailing `/**`; Biome's own lint flags both older forms:

```jsonc
"includes": ["!!apps/web", "!!apps/web-next", "!!tools/oxlint/anti-slop"]
```

- `apps/web` — Oxfmt/Oxlint territory; two formatters on the same files rewrite each other.
- `apps/web-next` — nested `biome.jsonc`; a plain `!` is not enough because Biome 2.x still descends into nested configs.
- `tools/oxlint/anti-slop` — **vendored** from `github.com/dmmulroy/anti-slop`; reformatting makes every upstream sync conflict.

**A single `!` is not sufficient for `apps/web-next`.** Force-ignore stops the scanner descending at all.

### Vercel cutover checklist

1. Set the Vercel project **Root Directory** to `apps/web` (Astro). Framework should be **Astro** (`apps/web/vercel.json` sets `"framework": "astro"` — overrides a leftover Next.js preset).
2. Node: app `engines.node` is `22.x` (avoid open `>=22` ranges that jump to 24.x on Vercel).
3. Install uses repo-root `bun install --frozen-lockfile` via `apps/web/vercel.json` (Bun **1.4.5**).
4. Live content is MDX in git (`packages/content`); a push rebuilds. `apps/web` `build` compiles Graft then Astro — root Turbo `bun build` also builds Next locally and must not be the Vercel command.
5. Confirm env vars on the Astro project (`RESEND_*`, `SPOTIFY_*`, BotID/Vercel analytics as needed). No Sanity vars.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
