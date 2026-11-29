"use client";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

import ScrollProvider from "@/components/scroll-provider";
import SpotifyLazy from "@/components/spotify-lazy";
import { ThemeProvider } from "@/components/theme-provider";
import Footer from "@/components/ui/footer";
import Navbar from "@/components/ui/navbar";

/** Full-screen tool pages: no footer or floating Spotify card, and a compact navbar. */
const isFocusPage = (pathname: string) => /^\/ai\/?$/u.test(pathname);

const AppShell = ({
  children,
  pathname,
}: {
  children: ReactNode;
  pathname: string;
}) => {
  const focus = isFocusPage(pathname);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      disableTransitionOnChange
      enableSystem
      storageKey="andy-theme"
    >
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          <ScrollProvider>
            <Navbar compact={focus} pathname={pathname} />
            <main>{children}</main>
            {!focus && <Footer />}
            {!focus && <SpotifyLazy />}
            {/* Vercel-only beacons; skipped on the Cloudflare build (see CLOUDFLARE.md). */}
            {import.meta.env.PUBLIC_DEPLOY_TARGET !== "cloudflare" && (
              <>
                <Analytics />
                <SpeedInsights />
              </>
            )}
          </ScrollProvider>
        </MotionConfig>
      </LazyMotion>
    </ThemeProvider>
  );
};

export default AppShell;
