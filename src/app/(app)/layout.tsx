import dynamic from "next/dynamic";
import { ViewTransition } from "react";

import { EntryPathCleanup } from "@/components/entry-reveal-guard";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

import { AppLayoutRoot } from "./app-layout-root";

const ScrollToTop = dynamic(() =>
  import("@/components/scroll-to-top").then((mod) => mod.ScrollToTop)
);

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppLayoutRoot>
      <EntryPathCleanup />
      <SiteHeader />
      <ViewTransition>
        <main className="max-w-screen overflow-x-clip px-2">{children}</main>
      </ViewTransition>
      <SiteFooter />
      <ScrollToTop />
    </AppLayoutRoot>
  );
}
