// @ts-check
import { fileURLToPath } from "node:url";

import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

import { codeThemeDark, codeThemeLight } from "./src/lib/code-themes.ts";
import { giveawayWords } from "./src/lib/giveaway/words-plugin.ts";

// Deploy target. Vercel is the default and stays untouched; set
// DEPLOY_TARGET=cloudflare (Cloudflare Workers Builds) to swap in the
// Cloudflare adapter. See CLOUDFLARE.md.
const isCloudflare = process.env.DEPLOY_TARGET === "cloudflare";

const loadCloudflareAdapter = async () => {
  const { default: cloudflare } = await import("@astrojs/cloudflare");

  return cloudflare({
    // Images are optimised with sharp at build time and served as static
    // files; no Cloudflare Images binding needed.
    imageService: "compile",
    // Prerendered pages read the compiled Graft SQLite index from disk
    // (node:fs), so prerender in Node rather than workerd.
    prerenderEnvironment: "node",
  });
};

const adapter = isCloudflare ? await loadCloudflareAdapter() : vercel();

// Workers Builds names the branch it's building; anything but master is a
// preview, where the giveaway can be tried before it opens.
const previewBranch = process.env.WORKERS_CI_BRANCH;

const isBranchPreview = Boolean(previewBranch) && previewBranch !== "master";

/** @type {NonNullable<import("astro").AstroUserConfig["vite"]>} */
const viteConfig = {
  define: {
    "import.meta.env.PUBLIC_BRANCH_PREVIEW": JSON.stringify(
      String(isBranchPreview)
    ),
  },
  plugins: [
    tailwindcss(),
    giveawayWords(
      fileURLToPath(
        new URL("../../packages/content/.graft/index.db", import.meta.url)
      )
    ),
  ],
};

if (isCloudflare) {
  // Lets the base layout skip Vercel Analytics / Speed Insights off Vercel.
  viteConfig.define = {
    ...viteConfig.define,
    "import.meta.env.PUBLIC_DEPLOY_TARGET": JSON.stringify("cloudflare"),
  };
  // @vercel/og's edge build fetches its bundled font at module scope, which
  // workerd forbids; workers-og is the API-compatible Workers port.
  // Hyperdrive's binding only exists on Workers, so only this build reads it.
  viteConfig.resolve = {
    alias: {
      "@/lib/giveaway/hyperdrive": fileURLToPath(
        new URL("src/lib/giveaway/hyperdrive.cloudflare.ts", import.meta.url)
      ),
      "@vercel/og": "workers-og",
    },
  };
}

/** @type {import("astro").AstroUserConfig} */
const config = {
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
  integrations: [
    react(),
    mdx(),
    // The giveaway's own page is for search; its forms and dashboard aren't.
    sitemap({ filter: (page) => !/\/giveaway\/.+/u.test(page) }),
  ],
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
  // Prefetch + ClientRouter: near-instant in-site navigations.
  // ClientRouter also defaults prefetchAll; keep this explicit for non-VT pages.
  prefetch: {
    defaultStrategy: "viewport",
    prefetchAll: true,
  },
  site: "https://www.andersonjoseph.com",
  trailingSlash: "never",
  vite: viteConfig,
};

// Astro sessions aren't used; stop the Cloudflare adapter provisioning a
// SESSION KV namespace. Vercel keeps Astro's default.
if (isCloudflare) {
  config.session = false;
}

export default defineConfig(config);
