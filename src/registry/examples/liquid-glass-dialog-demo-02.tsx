"use client";

import { RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useRef, useState } from "react";

import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";
import {
  createConfirm,
  LiquidGlassDialog,
  LiquidGlassDialogClose,
  LiquidGlassDialogContent,
  LiquidGlassDialogDescription,
  LiquidGlassDialogFooter,
  LiquidGlassDialogIcon,
  LiquidGlassDialogTitle,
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

export default function LiquidGlassDialogDemo2() {
  const [ask] = useState(() => createConfirm());
  const [emptied, setEmptied] = useState(false);
  const [suppress, setSuppress] = useState(false);
  const suppressed = useRef(false);
  const [asking, setAsking] = useState(true);

  const empty = async () => {
    if (!asking) return setEmptied(true);
    if (!(await ask())) return;
    setEmptied(true);
    if (suppressed.current) setAsking(false);
  };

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

      {emptied ? (
        <LiquidGlassButton
          size="lg"
          icon={<RotateCcwIcon className="size-4" />}
          iconPosition="start"
          onClick={() => setEmptied(false)}
        >
          Put them back
        </LiquidGlassButton>
      ) : (
        <LiquidGlassButton
          size="lg"
          icon={<Trash2Icon className="size-4" />}
          iconPosition="start"
          onClick={() => void empty()}
        >
          Empty Trash
        </LiquidGlassButton>
      )}

      <LiquidGlassDialog alert controller={ask.controller}>
        <LiquidGlassDialogContent>
          <LiquidGlassDialogIcon>
            <Trash2Icon />
          </LiquidGlassDialogIcon>
          <LiquidGlassDialogTitle>Empty the trash?</LiquidGlassDialogTitle>
          <LiquidGlassDialogDescription>
            Three boards will be deleted for good. You can&apos;t undo this.
          </LiquidGlassDialogDescription>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm select-none">
            <input
              type="checkbox"
              checked={suppress}
              onChange={(e) => {
                suppressed.current = e.target.checked;
                setSuppress(e.target.checked);
              }}
              className="size-4 accent-[#0088ff]"
            />
            <span>Don&apos;t ask again</span>
          </label>
          <LiquidGlassDialogFooter>
            <LiquidGlassDialogClose>Cancel</LiquidGlassDialogClose>
            <LiquidGlassDialogClose variant="solid" value="confirm">
              Empty Trash
            </LiquidGlassDialogClose>
          </LiquidGlassDialogFooter>
        </LiquidGlassDialogContent>
      </LiquidGlassDialog>
    </div>
  );
}
