"use client";

import { ChevronRightIcon, PlusIcon } from "lucide-react";

import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";
import { LiquidGlassGroup } from "@/registry/liquid-glass-group/liquid-glass-group";

const TINTS = [0, 0.25, 0.5, 0.75, 1] as const;

export default function LiquidGlassButtonDemo04() {
  return (
    <div className="flex flex-col gap-6 px-6 py-8">
      <LiquidGlassGroup className="grid grid-cols-[5.5rem_1fr] items-center gap-x-6 gap-y-5">
        <span className="text-right text-xs font-medium text-neutral-500">
          material
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          <LiquidGlassButton material="clear">Clear</LiquidGlassButton>
          <LiquidGlassButton
            material="tinted"
            className="bg-sky-500 text-white"
          >
            Save
          </LiquidGlassButton>
          <LiquidGlassButton
            material="tinted"
            className="bg-red-500 text-white"
          >
            Delete
          </LiquidGlassButton>
          <LiquidGlassButton
            material="tinted"
            className="bg-zinc-500 text-white"
          >
            Share
          </LiquidGlassButton>
        </div>

        <span className="text-right text-xs font-medium text-neutral-500">
          tint
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          {TINTS.map((t) => (
            <div key={`tint-${t}`} className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff6b35]"
              />
              <LiquidGlassButton tint={t}>{t}</LiquidGlassButton>
            </div>
          ))}
        </div>

        <span className="text-right text-xs font-medium text-neutral-500">
          size
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          <LiquidGlassButton size="sm">sm</LiquidGlassButton>
          <LiquidGlassButton size="md">md</LiquidGlassButton>
          <LiquidGlassButton size="lg">lg</LiquidGlassButton>
          <LiquidGlassButton size="xl">xl</LiquidGlassButton>
        </div>

        <span className="text-right text-xs font-medium text-neutral-500">
          icon
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          <LiquidGlassButton
            icon={<ChevronRightIcon className="size-4" />}
            iconPosition="end"
          >
            Next
          </LiquidGlassButton>
          <LiquidGlassButton
            icon={<PlusIcon className="size-4" />}
            iconPosition="start"
          >
            Add
          </LiquidGlassButton>
        </div>

        <span className="text-right text-xs font-medium text-neutral-500">
          pull
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          <LiquidGlassButton pull>Hold and drag</LiquidGlassButton>
          <LiquidGlassButton pull={false}>Stays put</LiquidGlassButton>
        </div>
      </LiquidGlassGroup>
    </div>
  );
}
