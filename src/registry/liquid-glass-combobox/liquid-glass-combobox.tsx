"use client";

import type * as React from "react";
import { useCallback, useMemo, useState } from "react";

import {
  LiquidGlassMenu,
  type LiquidGlassMenuAlign,
  LiquidGlassMenuContent,
  LiquidGlassMenuItem,
  type LiquidGlassMenuSide,
  LiquidGlassMenuTrigger,
} from "@/registry/liquid-glass-menu/liquid-glass-menu";

export interface LiquidGlassComboboxOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface LiquidGlassComboboxProps {
  /** Selectable options as strings or option objects. */
  options: readonly (string | LiquidGlassComboboxOption)[];
  /** Controlled selected value. */
  value?: string;
  /** Initial value in uncontrolled mode. */
  defaultValue?: string;
  /** Called when the selected value changes. */
  onValueChange?: (value: string) => void;
  /** Placeholder when no option is selected. */
  placeholder?: string;
  /** Width of the button and popup menu in px. @default 180 */
  width?: number;
  /** Preferred side for the menu. @default "bottom" */
  side?: LiquidGlassMenuSide;
  /** Alignment along the chosen side. @default "start" */
  align?: LiquidGlassMenuAlign;
  /** Offset from the anchor edge in px (0 morphs in-place over the trigger). @default 0 */
  sideOffset?: number;
  /** Disables interaction. @default false */
  disabled?: boolean;
  /** Glass material preset. @default "clear" */
  material?: "clear" | "tinted";
  /** Backdrop blur level (0.35 = 1x preset blur). @default 0.35 */
  blur?: number;
  /** Refraction intensity multiplier. @default 1 */
  refractionLevel?: number;
  /** Specular rim highlight opacity (0.55 = 1x preset). @default 0.55 */
  specularOpacity?: number;
  /** Specular saturation multiplier. @default 6 */
  specularSaturation?: number;
  /** Surface tint opacity (0 to 1). @default 0 */
  tint?: number;
  /** Accessible label for the combobox button. */
  "aria-label"?: string;
  /** Additional classes for the trigger button. */
  className?: string;
  /** Additional classes for the popup content. */
  contentClassName?: string;
}

export function LiquidGlassCombobox({
  options,
  value: controlledValue,
  defaultValue,
  onValueChange,
  placeholder = "Select...",
  width = 180,
  side = "bottom",
  align = "start",
  sideOffset = 0,
  disabled = false,
  material = "clear",
  blur = 0.35,
  refractionLevel = 1,
  specularOpacity = 0.55,
  specularSaturation = 6,
  tint = 0,
  "aria-label": ariaLabel,
  className,
  contentClassName,
}: LiquidGlassComboboxProps) {
  const normalized = useMemo<LiquidGlassComboboxOption[]>(
    () =>
      options.map((opt) =>
        typeof opt === "string" ? { value: opt, label: opt } : opt
      ),
    [options]
  );

  const [uncontrolledValue, setUncontrolledValue] = useState<string>(
    () => defaultValue ?? normalized[0]?.value ?? ""
  );

  const isControlled = controlledValue !== undefined;
  const currentValue = isControlled ? controlledValue : uncontrolledValue;

  const selected = useMemo(
    () => normalized.find((o) => o.value === currentValue),
    [normalized, currentValue]
  );

  const handleSelect = useCallback(
    (next: string) => {
      if (!isControlled) setUncontrolledValue(next);
      if (next !== currentValue) {
        onValueChange?.(next);
      }
    },
    [isControlled, currentValue, onValueChange]
  );

  return (
    <LiquidGlassMenu>
      <LiquidGlassMenuTrigger
        chevron
        minWidth={width}
        disabled={disabled}
        material={material}
        blur={blur}
        refractionLevel={refractionLevel}
        specularOpacity={specularOpacity}
        specularSaturation={specularSaturation}
        icon={selected?.icon}
        aria-label={ariaLabel}
        className={className}
      >
        {selected?.label ?? placeholder}
      </LiquidGlassMenuTrigger>

      <LiquidGlassMenuContent
        role="listbox"
        side={side}
        align={align}
        sideOffset={sideOffset}
        width={width}
        material={material}
        blur={blur}
        refractionLevel={refractionLevel}
        specularOpacity={specularOpacity}
        specularSaturation={specularSaturation}
        tint={tint}
        className={contentClassName}
      >
        {normalized.map((opt) => (
          <LiquidGlassMenuItem
            key={opt.value}
            role="option"
            icon={opt.icon}
            checked={opt.value === currentValue}
            disabled={opt.disabled}
            onSelect={() => handleSelect(opt.value)}
          >
            {opt.label}
          </LiquidGlassMenuItem>
        ))}
      </LiquidGlassMenuContent>
    </LiquidGlassMenu>
  );
}
