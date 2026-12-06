import dynamic from "next/dynamic";
import type React from "react";

import {
  JYOTIRMOY_MARK_OUTLINE_PATHS,
  JyotirmoyMark,
} from "@/components/jyotirmoy-mark";
import { cn } from "@/lib/utils";

import { AsciiKoiPond } from "./ascii-koi-pond";

const BrandContextMenu = dynamic(() =>
  import("@/components/brand-context-menu").then((mod) => mod.BrandContextMenu)
);

export function ProfileCover() {
  return (
    <BrandContextMenu>
      <div
        className={cn(
          "entry-frame entry-trace relative isolate aspect-2/1 border-x border-edge select-none sm:aspect-3/1",
          "flex items-center justify-center text-black dark:text-white",
          "screen-line-before screen-line-after before:-top-px after:-bottom-px",
          "bg-black/0.75 dark:bg-white/0.75"
        )}
        style={{ "--trace-delay": "30ms" } as React.CSSProperties}
      >
        <div className="entry-pond absolute inset-0 z-0">
          <AsciiKoiPond />
        </div>

        <div className="pointer-events-none relative z-10 h-14 w-28 sm:h-16 sm:w-32">
          <svg
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 512 256"
            className="entry-mark-trace absolute inset-0 size-full text-foreground/75"
          >
            {JYOTIRMOY_MARK_OUTLINE_PATHS.map((d) => (
              <path
                key={d}
                d={d}
                pathLength={1}
                stroke="currentColor"
                strokeWidth={4}
                strokeLinejoin="miter"
                className="entry-mark-path"
              />
            ))}
          </svg>

          <JyotirmoyMark
            id="js-cover-mark"
            className="entry-mark-fill size-full"
          />
        </div>
      </div>
    </BrandContextMenu>
  );
}
