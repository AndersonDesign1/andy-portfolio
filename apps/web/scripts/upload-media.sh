#!/usr/bin/env bash
# Upload case study clips to the R2 media bucket with the right Content-Type
# and a long immutable cache. Keys come from the paths under the folder you
# pass, so case-studies/tare-gems/hero-v1.mp4 lands at that key.
#
#   bunx wrangler login                      # once, in a browser
#   bash scripts/upload-media.sh ./media     # folder holding case-studies/...
#
# Keys are versioned (hero-v1, hero-v2): to replace a clip, upload a new
# version and point the MDX at it. Never overwrite a key, since browsers and
# Cloudflare's cache keep the old file for up to a year. See MEDIA.md.
set -euo pipefail

BUCKET="${MEDIA_BUCKET:-andy-portfolio-media}"
ROOT="${1:?Pass the folder that holds case-studies/...}"
ROOT="${ROOT%/}"
CACHE="public, max-age=31536000, immutable"

type_for() {
  case "${1,,}" in
    *.mp4) echo "video/mp4" ;;
    *.webm) echo "video/webm" ;;
    *.mov) echo "video/quicktime" ;;
    *.webp) echo "image/webp" ;;
    *.jpg | *.jpeg) echo "image/jpeg" ;;
    *.png) echo "image/png" ;;
    *.avif) echo "image/avif" ;;
    *) echo "" ;;
  esac
}

find "$ROOT" -type f | sort | while read -r file; do
  key="${file#"$ROOT"/}"
  type="$(type_for "$file")"
  if [[ -z "$type" ]]; then
    echo "skip  $key (not a clip or picture)"
    continue
  fi
  echo "put   $key ($type)"
  bunx wrangler r2 object put "$BUCKET/$key" \
    --file "$file" \
    --content-type "$type" \
    --cache-control "$CACHE" \
    --remote </dev/null
done
