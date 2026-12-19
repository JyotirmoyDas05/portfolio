"use client";

import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";
import { LiquidGlassGroup } from "@/registry/liquid-glass-group/liquid-glass-group";

export default function LiquidGlassButtonDemo02() {
  return (
    <div className="flex flex-col items-center gap-6 px-6 py-8">
      <LiquidGlassGroup className="flex flex-wrap items-center justify-center gap-2.5">
        <LiquidGlassButton material="clear">Continue</LiquidGlassButton>
        <LiquidGlassButton material="tinted" className="bg-sky-500 text-white">
          Publish
        </LiquidGlassButton>
        <LiquidGlassButton material="tinted" className="bg-red-500 text-white">
          Delete
        </LiquidGlassButton>
        <LiquidGlassButton material="tinted" className="bg-zinc-500 text-white">
          Cancel
        </LiquidGlassButton>
      </LiquidGlassGroup>

      <LiquidGlassGroup className="flex flex-wrap items-center justify-center gap-2.5">
        <LiquidGlassButton
          material="tinted"
          size="sm"
          className="bg-emerald-500 text-white"
        >
          Small
        </LiquidGlassButton>
        <LiquidGlassButton
          material="tinted"
          size="md"
          className="bg-emerald-500 text-white"
        >
          Medium
        </LiquidGlassButton>
        <LiquidGlassButton
          material="tinted"
          size="lg"
          className="bg-emerald-500 text-white"
        >
          Large
        </LiquidGlassButton>
        <LiquidGlassButton
          material="tinted"
          size="xl"
          className="bg-emerald-500 text-white"
        >
          Extra large
        </LiquidGlassButton>
      </LiquidGlassGroup>
    </div>
  );
}
