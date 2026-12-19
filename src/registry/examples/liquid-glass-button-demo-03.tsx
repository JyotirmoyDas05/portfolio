"use client";

import { DiscIcon, PlusIcon } from "lucide-react";

import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";
import { LiquidGlassGroup } from "@/registry/liquid-glass-group/liquid-glass-group";

const TICKS = Array.from({ length: 61 }, (_, i) => ({
  id: `tick-${i}`,
  major: i % 5 === 0,
}));

export default function LiquidGlassButtonDemo03() {
  return (
    <div className="relative flex h-64 w-full items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 flex -translate-y-1/2 items-center justify-between px-4"
        style={{
          maskImage:
            "linear-gradient(to right, transparent, black 18%, black 82%, transparent)",
        }}
      >
        {TICKS.map((tick) => (
          <span
            key={tick.id}
            className={
              tick.major
                ? "h-5 w-px bg-black/15 dark:bg-white/15"
                : "h-2.5 w-px bg-black/8 dark:bg-white/8"
            }
          />
        ))}
      </div>

      <LiquidGlassGroup className="flex items-center gap-2.5">
        <LiquidGlassButton
          size="lg"
          className="w-12 !px-0"
          icon={<PlusIcon className="size-4" />}
          aria-label="Add"
        />
        <LiquidGlassButton size="lg">Hold and drag</LiquidGlassButton>
        <LiquidGlassButton
          material="tinted"
          size="lg"
          className="w-12 bg-red-500 !px-0 text-white"
          icon={<DiscIcon className="size-4" />}
          aria-label="Record"
        />
      </LiquidGlassGroup>
    </div>
  );
}
