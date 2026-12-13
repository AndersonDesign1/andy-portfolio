#!/usr/bin/env bash
# Upload case study clips to the R2 media bucket with the right Content-Type
# and a long immutable cache. Keys come from the paths under the folder you
# pass, so tare-gems/hero-v1.mp4 lands at that key.
#
#   bunx wrangler login                      # once, in a browser
#   bash scripts/upload-media.sh ./media     # folder holding one folder per study
#
# Keys are versioned (hero-v1, hero-v2): to replace a clip, upload a new
# version and point the MDX at it. Never overwrite a key, since browsers and
# Cloudflare's cache keep the old file for up to a year: a key that already
# answers on the public media host is skipped. See MEDIA.md.
set -euo pipefail

BUCKET="${MEDIA_BUCKET:-andy-portfolio-media}"
PUBLIC="${PUBLIC_MEDIA_URL:-https://media.andersonjoseph.com}"
ROOT="${1:?Pass the folder that holds one folder per study}"
ROOT="${ROOT%/}"
CACHE="public, max-age=31536000, immutable"

type_for() {
  case "$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')" in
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
  if curl -fsI "$PUBLIC/$key" >/dev/null 2>&1; then
    echo "skip  $key (already uploaded; use a new version name)"
    continue
  fi
  echo "put   $key ($type)"
  bunx wrangler r2 object put "$BUCKET/$key" \
    --file "$file" \
    --content-type "$type" \
    --cache-control "$CACHE" \
    --remote </dev/null
done
