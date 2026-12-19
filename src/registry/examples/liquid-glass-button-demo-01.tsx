"use client";

import { PlayIcon } from "lucide-react";

import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";

const COLS = 13;
const ROWS = 7;

const CELLS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const c = (i % COLS) - (COLS - 1) / 2;
  const r = Math.floor(i / COLS) - (ROWS - 1) / 2;
  const dist = Math.hypot(c / (COLS / 2), r / (ROWS / 2));
  return {
    id: `cell-${i}`,
    opacity: Math.max(0, 1 - dist * dist),
  };
});

export default function LiquidGlassButtonDemo01() {
  return (
    <div className="relative flex h-64 w-full items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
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

      <LiquidGlassButton
        size="xl"
        tint={0}
        icon={<PlayIcon className="size-4" />}
        iconPosition="start"
      >
        Play
      </LiquidGlassButton>
    </div>
  );
}
