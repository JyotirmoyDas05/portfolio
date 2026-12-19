"use client";

import { Link2Icon } from "lucide-react";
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

const PHOTOS = [
  "#0a84ff",
  "#ff6b3d",
  "#ffd60a",
  "#30d158",
  "#bf5af2",
  "#ff375f",
  "#64d2ff",
  "#ff9f0a",
];

export default function LiquidGlassDialogDemo4() {
  const [copied, setCopied] = useState(false);

  return (
    <div className="relative isolate flex h-[26rem] w-full max-w-xl items-end justify-center overflow-clip rounded-[28px] bg-white pb-8 text-neutral-900 dark:bg-neutral-900 dark:text-white">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 flex flex-col p-5"
      >
        <div className="flex items-baseline justify-between px-1 pb-4">
          <span className="text-lg font-semibold tracking-tight">
            Lisbon, May
          </span>
          <span className="text-sm opacity-60">8 photos</span>
        </div>
        <div className="grid flex-1 grid-cols-4 gap-3">
          {PHOTOS.map((colour) => (
            <span
              key={colour}
              className="rounded-2xl"
              style={{ background: colour }}
            />
          ))}
        </div>
      </div>

      <LiquidGlassDialog modal="trap-focus">
        <LiquidGlassDialogTrigger
          size="lg"
          icon={<Link2Icon />}
          iconPosition="start"
        >
          {copied ? "Link copied" : "Share album"}
        </LiquidGlassDialogTrigger>
        <LiquidGlassDialogContent inline>
          <LiquidGlassDialogTitle>Share This Album</LiquidGlassDialogTitle>
          <LiquidGlassDialogDescription>
            Anyone with the link can see all 8 photos. You can turn it off at
            any time.
          </LiquidGlassDialogDescription>
          <LiquidGlassDialogFooter>
            <LiquidGlassDialogClose>Not Now</LiquidGlassDialogClose>
            <LiquidGlassDialogClose
              variant="solid"
              onClick={() => setCopied(true)}
            >
              Copy Link
            </LiquidGlassDialogClose>
          </LiquidGlassDialogFooter>
        </LiquidGlassDialogContent>
      </LiquidGlassDialog>
    </div>
  );
}
