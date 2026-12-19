"use client";

import { LiquidGlassSwitch } from "@/registry/liquid-glass-switch/liquid-glass-switch";

export default function LiquidGlassSwitchDemo2() {
  return (
    <LiquidGlassSwitch
      thumbColor="rgba(59, 130, 246, 0.95)"
      trackColorOff="#e7e5e4"
      trackColorOn="#173462"
      toastEnabled
      toastMessage="Color Changed"
    />
  );
}
