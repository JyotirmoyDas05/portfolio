"use client";

import { useSelectedLayoutSegment } from "next/navigation";

// Avoid :has() on the root to prevent full-page Chrome restyles
export function AppLayoutRoot({ children }: { children: React.ReactNode }) {
  const segment = useSelectedLayoutSegment();

  return (
    <div
      data-layout={segment === "(wide)" ? "wide" : undefined}
      className="group/layout relative isolate"
    >
      {children}
    </div>
  );
}
