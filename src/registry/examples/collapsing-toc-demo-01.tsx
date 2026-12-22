"use client";

import { useRef } from "react";

import {
  CollapsingToc,
  type CollapsingTocItem,
} from "@/registry/collapsing-toc/collapsing-toc";

const SECTIONS: (CollapsingTocItem & { body: string })[] = [
  {
    url: "#toc-demo-intro",
    title: "Introduction",
    depth: 1,
    body: "Hover the dashes on the right edge to expand the outline with a staggered blur reveal. Scroll this article to watch the active dash track continuously.",
  },
  {
    url: "#toc-demo-motion",
    title: "Motion Principles",
    depth: 2,
    body: "Quiet while reading, immediately legible when inspected. Every transition uses a single deceleration curve so the outline breathes without distracting.",
  },
  {
    url: "#toc-demo-curves",
    title: "Easing & Timing",
    depth: 3,
    body: "Rows expand from 10px to 24px while labels unblur from 4px and glide into place with a progressive 35ms stagger.",
  },
  {
    url: "#toc-demo-collapse",
    title: "Dash Baseline",
    depth: 3,
    body: "All dashes share a common edge baseline; dash length encodes topic depth while the active bar extends to full width.",
  },
  {
    url: "#toc-demo-panning",
    title: "Edge-Zone Panning",
    depth: 2,
    body: "For long outlines, the middle 70% stays locked so click targets never shift, while drifting near the top or bottom fades pans smoothly.",
  },
  {
    url: "#toc-demo-references",
    title: "References",
    depth: 2,
    body: "Inspired by Noe Chague's collapsing table of contents, adapted with hierarchy nesting, edge-zone panning, and left/right placement.",
  },
];

export default function CollapsingTocDemo1() {
  const scrollRef = useRef<HTMLDivElement>(null);

  return (
    <div className="relative h-80 w-full max-w-md overflow-hidden rounded-xl border border-border bg-background">
      <div
        ref={scrollRef}
        className="no-scrollbar h-full overflow-y-auto px-5 py-4 pr-14"
      >
        <div className="space-y-6 pb-20">
          {SECTIONS.map((section) => {
            const id = section.url.slice(1);
            return (
              <section key={id} id={id} className="space-y-1.5">
                <h3
                  className={
                    section.depth === 1
                      ? "text-sm font-semibold text-foreground"
                      : section.depth === 2
                        ? "text-[13px] font-medium text-foreground"
                        : "text-xs font-medium text-muted-foreground"
                  }
                >
                  {section.title}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {section.body}
                </p>
              </section>
            );
          })}
        </div>
      </div>

      <CollapsingToc
        items={SECTIONS}
        side="right"
        containerRef={scrollRef}
        scrollOffset={48}
      />
    </div>
  );
}
