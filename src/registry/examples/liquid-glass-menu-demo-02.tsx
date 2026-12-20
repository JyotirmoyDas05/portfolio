"use client";

import { Copy, Ellipsis, FolderInput, Share, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  LiquidGlassMenu,
  LiquidGlassMenuContent,
  LiquidGlassMenuItem,
  LiquidGlassMenuLabel,
  LiquidGlassMenuSeparator,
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

export default function LiquidGlassMenuDemo02() {
  const [pinned, setPinned] = useState(true);
  const [status, setStatus] = useState("Ready");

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
        <LiquidGlassMenuTrigger aria-label="More actions" icon={<Ellipsis />} />
        <LiquidGlassMenuContent align="center" width={236}>
          <LiquidGlassMenuLabel>Document</LiquidGlassMenuLabel>
          <LiquidGlassMenuItem
            icon={<Copy />}
            shortcut="Ctrl D"
            onSelect={() => setStatus("Duplicated")}
          >
            Duplicate
          </LiquidGlassMenuItem>
          <LiquidGlassMenuItem
            icon={<Share />}
            shortcut="Ctrl S"
            onSelect={() => setStatus("Shared")}
          >
            Share
          </LiquidGlassMenuItem>
          <LiquidGlassMenuItem
            icon={<FolderInput />}
            checked={pinned}
            closeOnSelect={false}
            onSelect={() => {
              setPinned((prev) => !prev);
              setStatus(pinned ? "Unpinned" : "Pinned");
            }}
          >
            Pin to Sidebar
          </LiquidGlassMenuItem>
          <LiquidGlassMenuSeparator />
          <LiquidGlassMenuItem
            icon={<Trash2 />}
            destructive
            shortcut="Del"
            onSelect={() => setStatus("Moved to Trash")}
          >
            Delete
          </LiquidGlassMenuItem>
        </LiquidGlassMenuContent>
      </LiquidGlassMenu>

      <p className="font-mono text-xs text-muted-foreground">{status}</p>
    </div>
  );
}
