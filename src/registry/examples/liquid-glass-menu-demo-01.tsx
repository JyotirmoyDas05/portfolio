"use client";

import { Download, Heart, Link2, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import {
  LiquidGlassMenu,
  LiquidGlassMenuContent,
  LiquidGlassMenuItem,
  LiquidGlassMenuTrigger,
} from "@/registry/liquid-glass-menu/liquid-glass-menu";

const COLS = 17;
const ROWS = 9;

const CELLS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  const d = Math.hypot(
    (col - (COLS - 1) / 2) / (COLS / 2),
    (row - (ROWS - 1) / 2) / (ROWS / 2)
  );
  return {
    id: `${row}-${col}`,
    opacity: Math.min(1, Math.max(0, (1 - d) / 0.5)),
  };
});

export default function LiquidGlassMenuDemo01() {
  const [lastAction, setLastAction] = useState<string>(
    "Press, slide, or click"
  );

  return (
    <div className="relative isolate flex min-h-72 w-full flex-col items-center justify-center gap-4 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(17,40px)]"
      >
        {CELLS.map((cell) => (
          <span
            key={cell.id}
            className="relative size-10"
            style={{ opacity: cell.opacity }}
          >
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>

      <LiquidGlassMenu>
        <LiquidGlassMenuTrigger icon={<SlidersHorizontal />}>
          Options
        </LiquidGlassMenuTrigger>
        <LiquidGlassMenuContent width={210}>
          <LiquidGlassMenuItem
            icon={<Heart />}
            onSelect={() => setLastAction("Added to Favorites")}
          >
            Favorite
          </LiquidGlassMenuItem>
          <LiquidGlassMenuItem
            icon={<Download />}
            onSelect={() => setLastAction("Download started")}
          >
            Download
          </LiquidGlassMenuItem>
          <LiquidGlassMenuItem
            icon={<Link2 />}
            onSelect={() => setLastAction("Link copied")}
          >
            Copy Link
          </LiquidGlassMenuItem>
        </LiquidGlassMenuContent>
      </LiquidGlassMenu>

      <p className="font-mono text-xs text-muted-foreground">{lastAction}</p>
    </div>
  );
}
