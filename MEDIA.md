# Case study video slots

The case study pages have places for short looping clips. Until a clip is
added, the slot shows its still (the site-hosted fallback or the clip's
poster) instead, or nothing when it has neither.

## The slots

| Study         | Slot           | Frame   | What it shows                                   |
| ------------- | -------------- | ------- | ----------------------------------------------- |
| Welup Digital | `hero`         | plain   | Scrolling the rebuilt Welup Digital site        |
| Welup Digital | `steps`        | phone   | Editing a Welup landing page in Sanity          |
| PromptEarn    | `hero`         | browser | PromptEarn's pages loading after the speed work |
| PromptEarn    | `steps`        | browser | Rankings and traffic climbing in Search Console |
| Graft         | `step` 1 to 4  | plain   | One clip in each of steps 1 to 4 (of five)      |
| Flik          | `hero`         | plain   | Scrolling Flik's home page to the first sale    |
| Flik          | `step` 3, 4, 7 | plain   | Buying on a phone, store layouts, the dashboard |

`hero` sits under the brief. `steps` sits at the end of the last step. `step`
sits inside the step its `step` number names.

## Sizes and formats

- **Browser frame:** 1600 × 1000 (16:10).
- **Phone frame:** 1080 × 2340 (9:19.5).
- **Length:** 6 to 12 seconds, made to loop cleanly.
- **Plain frame:** 1920 × 1080 (16:9), a film with its own background.
- **Files:** WebM (VP9) is enough on its own: leave `src` out and fill in
  `webm`. An MP4 (H.264) is optional, for older browsers that can't play WebM;
  with both, the WebM is offered first.
- **Audio:** none. The clips play muted.
- **Poster:** a still of the first frame (WebP or JPG, same size), shown
  before the clip starts and when it can't play.
- Keep each file under about 2 MB.

The clips play when they scroll into view and pause when they leave. With
reduced motion turned on they stay paused behind a play button. The poster
(or the study's still) shows until the first frame is ready, so a slow or
missing clip never leaves an empty box.

## Where clips live

Clips are served from the R2 bucket `andy-portfolio-media`, not from the
build, so a 20 MB film never ships with the site. The site reads them from a
public base URL set at build time:

```
PUBLIC_MEDIA_URL=https://media.andersonjoseph.com
```

That's a custom domain on the bucket, which puts every clip behind
Cloudflare's cache (the visitor gets it from the nearest location, Lagos
included). Don't use the bucket's r2.dev address for the live site: it is rate
limited and not cached.

Because it's a plain URL, the same build works on Cloudflare Workers and on
Vercel. Set it in Workers Builds (Settings, Build, Variables) and, if the site
goes back there, in the Vercel project.

Without `PUBLIC_MEDIA_URL`, bucket keys resolve to nothing and each slot keeps
showing its still, so a missing setting never shows a broken player.

## Adding a clip

1. Name it with a version: `<study>/hero-v1.mp4` (the bucket keeps one folder per study), plus
   `hero-v1.webm` and a `hero-v1.webp` poster. To change a clip later, upload
   `hero-v2` and point the MDX at it. Don't overwrite a key: the files are
   cached for a year.
2. Upload, from `apps/web`:

   ```bash
   bunx wrangler login                    # once
   bash scripts/upload-media.sh ./media   # folder holding one folder per study
   ```

   The script sets `Content-Type` (Safari won't play a video sent as
   `application/octet-stream`) and `Cache-Control: public, max-age=31536000,
   immutable`. Uploading through the R2 dashboard also works; add a Cache Rule
   on the media domain then, since the dashboard sets no cache header.
3. In the study's MDX (`packages/content/content/case-studies/*.mdx`), fill
   in the matching entry under `story.media` with the keys:

   ```yaml
   media:
     - slot: hero
       frame: plain
       label: A walk through Welup Digital
       src: welup-digital/hero-v1.mp4
       webm: welup-digital/hero-v1.webm
       poster: welup-digital/hero-v1.webp
   ```

4. Push. The build compiles Graft and picks it up.

`label` is the clip's alt text, so describe what it shows. `frame` is
`browser` or `phone` for a screen-only loop drawn inside a CSS device, or
`plain` for a 16:9 film that brings its own stage (the Welup Digital hero is
plain). A path with a leading slash (`/media/clip.mp4`) still loads from
`apps/web/public/`.

Every clip loads metadata only (`preload="metadata"`) until it plays; the still
underneath shows while it loads.

## Uploading from Graft

`graft asset put <file> <key>` from `@usegraft/assets` writes to any
S3-compatible store, R2 included, with an R2 API token:

```
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_BUCKET=andy-portfolio-media
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
S3_PUBLIC_URL=https://media.andersonjoseph.com
```

Since @usegraft/assets 1.0.0-beta.11 it sends MP4 and WebM files with their
video type and a year-long cache header for a new key, so it works for clips as
well as the script above. Set all of the `S3_*` variables: with none set, Graft
saves the file in a local `public/` folder instead of the bucket.
