// @ts-check
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

import { codeThemeDark, codeThemeLight } from "./src/lib/code-themes.ts";

// Deploy target. Vercel is the default and stays untouched; set
// DEPLOY_TARGET=cloudflare (Cloudflare Workers Builds) to swap in the
// Cloudflare adapter. See CLOUDFLARE.md.
const isCloudflare = process.env.DEPLOY_TARGET === "cloudflare";

const adapter = isCloudflare
  ? (await import("@astrojs/cloudflare")).default({
      // Images are optimised with sharp at build time and served as static
      // files; no Cloudflare Images binding needed.
      imageService: "compile",
      // Prerendered pages read the compiled Graft SQLite index from disk
      // (node:fs), so prerender in Node rather than workerd.
      prerenderEnvironment: "node",
    })
  : vercel();

export default defineConfig({
  adapter,
  image: {
    remotePatterns: [
      { hostname: "mosaic.scdn.co", protocol: "https" },
      { hostname: "i.scdn.co", protocol: "https" },
      { hostname: "image-cdn-ak.spotifycdn.com", protocol: "https" },
      { hostname: "image-cdn-fa.spotifycdn.com", protocol: "https" },
      { hostname: "wrapped-images.spotifycdn.com", protocol: "https" },
    ],
  },
  integrations: [react(), mdx(), sitemap()],
  // Blog code blocks: the same WCAG AA grayscale pair as /ai answers. No
  // default colour: tokens carry --shiki-light / --shiki-dark and global.css
  // picks one per theme (the blog's <pre> supplies its own background).
  markdown: {
    shikiConfig: {
      defaultColor: false,
      themes: { dark: codeThemeDark, light: codeThemeLight },
    },
  },
  output: "static",
  // Astro sessions aren't used; stop the Cloudflare adapter provisioning a
  // SESSION KV namespace. Vercel keeps Astro's default.
  ...(isCloudflare ? { session: false } : {}),
  // Prefetch + ClientRouter: near-instant in-site navigations.
  // ClientRouter also defaults prefetchAll; keep this explicit for non-VT pages.
  prefetch: {
    defaultStrategy: "viewport",
    prefetchAll: true,
  },
  site: "https://www.andersonjoseph.com",
  trailingSlash: "never",
  vite: {
    plugins: [tailwindcss()],
    // @vercel/og's edge build fetches its bundled font at module scope, which
    // workerd forbids; workers-og is the API-compatible Workers port.
    ...(isCloudflare
      ? {
          // Lets app-shell skip Vercel Analytics / Speed Insights off Vercel.
          define: {
            "import.meta.env.PUBLIC_DEPLOY_TARGET":
              JSON.stringify("cloudflare"),
          },
          resolve: { alias: { "@vercel/og": "workers-og" } },
        }
      : {}),
  },
});
