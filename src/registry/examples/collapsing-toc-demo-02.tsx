"use client";

import { useRef } from "react";

import {
  CollapsingToc,
  type CollapsingTocItem,
} from "@/registry/collapsing-toc/collapsing-toc";

const SECTIONS: (CollapsingTocItem & { body: string })[] = [
  {
    url: "#toc-left-overview",
    title: "Overview",
    depth: 2,
    body: "Set side='left' to anchor the dash baseline on the left edge, mirroring the reveal direction and dash collapse origin.",
  },
  {
    url: "#toc-left-hierarchy",
    title: "Nested Headings",
    depth: 3,
    body: "Deeper headings render shorter dashes on the same left spine and indent neatly when expanded.",
  },
  {
    url: "#toc-left-keyboard",
    title: "Keyboard Support",
    depth: 2,
    body: "Tabbing into the outline expands it via :has(:focus-visible), while pointer clicks blur automatically so it collapses on mouse leave.",
  },
  {
    url: "#toc-left-summary",
    title: "Summary",
    depth: 2,
    body: "Works with window scrolling on full articles or scoped to any scrollable container via containerRef.",
  },
];

export default function CollapsingTocDemo2() {
  const scrollRef = useRef<HTMLDivElement>(null);

  return (
    <div className="relative h-72 w-full max-w-md overflow-hidden rounded-xl border border-border bg-background">
      <CollapsingToc
        items={SECTIONS}
        side="left"
        containerRef={scrollRef}
        scrollOffset={48}
      />

      <div
        ref={scrollRef}
        className="no-scrollbar h-full overflow-y-auto px-5 py-4 pl-14"
      >
        <div className="space-y-6 pb-20">
          {SECTIONS.map((section) => {
            const id = section.url.slice(1);
            return (
              <section key={id} id={id} className="space-y-1.5">
                <h3 className="text-[13px] font-medium text-foreground">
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
    </div>
  );
}
