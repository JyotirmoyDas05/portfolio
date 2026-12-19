"use client";

import { LiquidGlassSwitch } from "@/registry/liquid-glass-switch/liquid-glass-switch";

export default function LiquidGlassSwitchDemo3() {
  return (
    <LiquidGlassSwitch
      blur={0.3}
      specularOpacity={0.7}
      specularSaturation={8}
      refractionLevel={1.2}
      soundEnabled={false}
    />
  );
}
