"use client";

import { PencilIcon } from "lucide-react";
import { useState } from "react";

import {
  LiquidGlassDialog,
  LiquidGlassDialogClose,
  LiquidGlassDialogContent,
  LiquidGlassDialogDescription,
  LiquidGlassDialogFooter,
  LiquidGlassDialogTitle,
  LiquidGlassDialogTrigger,
} from "@/registry/liquid-glass-dialog/liquid-glass-dialog";

const COLS = 13;
const ROWS = 7;

const fade = (col: number, row: number) => {
  const distance = Math.hypot(
    (col - (COLS - 1) / 2) / (COLS / 2),
    (row - (ROWS - 1) / 2) / (ROWS / 2)
  );
  return Math.min(1, Math.max(0, (1 - distance) / 0.45));
};

const CELLS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  return { id: `${row}-${col}`, opacity: fade(col, row) };
});

export default function LiquidGlassDialogDemo1() {
  const [name, setName] = useState("Spring launch");

  return (
    <div className="relative isolate flex h-80 w-full max-w-xl items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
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

      <LiquidGlassDialog>
        <LiquidGlassDialogTrigger
          size="lg"
          icon={<PencilIcon />}
          iconPosition="start"
        >
          {name}
        </LiquidGlassDialogTrigger>
        <LiquidGlassDialogContent>
          <LiquidGlassDialogTitle>Rename Board</LiquidGlassDialogTitle>
          <LiquidGlassDialogDescription>
            Everyone on the team will see the new name.
          </LiquidGlassDialogDescription>
          <form
            method="dialog"
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              const next = String(
                new FormData(event.currentTarget).get("name") ?? ""
              ).trim();
              if (next) setName(next);
            }}
          >
            <input
              name="name"
              aria-label="Board name"
              defaultValue={name}
              required
              autoComplete="off"
              className="-mx-2 h-12 rounded-full bg-current/8 px-5 outline-none placeholder:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]"
            />
            <LiquidGlassDialogFooter>
              <LiquidGlassDialogClose>Cancel</LiquidGlassDialogClose>
              <LiquidGlassDialogClose type="submit" variant="solid">
                Save
              </LiquidGlassDialogClose>
            </LiquidGlassDialogFooter>
          </form>
        </LiquidGlassDialogContent>
      </LiquidGlassDialog>
    </div>
  );
}
