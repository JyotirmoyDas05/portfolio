"use client";

import { cn } from "cn";
import type * as React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { captureDomSnapshot } from "@/registry/liquid-glass-webgpu/webgpu-dom-snapshot";
import {
  type AnyGlassSurface,
  ensureGlassRuntime,
  isGlassGpuSupported,
} from "@/registry/liquid-glass-webgpu/webgpu-engine";
import {
  clamp,
  createLightTracker,
  createSpring,
  type GlassMaterialPreset,
  MATERIAL_REGULAR,
  parseCssColorRgba,
  PressController,
  type RgbaTuple,
  type SpringState,
  stepLightTracker,
  stepSpringState,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

const DEFAULT_ACCENT: RgbaTuple = [0, 0.478, 1, 1];
const WELL_PAD = 18;

type RadioGroupContextValue = {
  value: string | undefined;
  setValue: (next: string) => void;
  disabled: boolean;
  accentColor: string;
  size: number;
};

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null);

export interface LiquidGlassRadioGroupProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onChange"> {
  /** Controlled selected radio value. */
  value?: string;
  /** Initial selected value in uncontrolled mode. */
  defaultValue?: string;
  /** Called when the selected radio changes. */
  onValueChange?: (value: string) => void;
  /** Layout direction. @default "vertical" */
  orientation?: "vertical" | "horizontal";
  /** Disables all radios in the group. @default false */
  disabled?: boolean;
  /** Shared accent color for all radios in the group. @default "#007AFF" */
  accentColor?: string;
  /** Shared well size in px. @default 22 */
  size?: number;
}

export function LiquidGlassRadioGroup({
  value: controlledValue,
  defaultValue,
  onValueChange,
  orientation = "vertical",
  disabled = false,
  accentColor = "#007AFF",
  size = 22,
  className,
  onKeyDown,
  children,
  ...rest
}: LiquidGlassRadioGroupProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState<
    string | undefined
  >(defaultValue);
  const isControlled = controlledValue !== undefined;
  const currentValue = isControlled ? controlledValue : uncontrolledValue;

  const groupRef = useRef<HTMLDivElement | null>(null);

  const setValue = useCallback(
    (next: string) => {
      if (disabled) return;
      if (!isControlled) setUncontrolledValue(next);
      if (next !== currentValue) {
        onValueChange?.(next);
      }
    },
    [disabled, isControlled, currentValue, onValueChange]
  );

  const ctxValue = useMemo<RadioGroupContextValue>(
    () => ({
      value: currentValue,
      setValue,
      disabled,
      accentColor,
      size,
    }),
    [currentValue, setValue, disabled, accentColor, size]
  );

  return (
    <RadioGroupContext.Provider value={ctxValue}>
      <div
        ref={groupRef}
        role="radiogroup"
        aria-orientation={orientation}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (disabled) return;
          const prevKey =
            orientation === "horizontal" ? "ArrowLeft" : "ArrowUp";
          const nextKey =
            orientation === "horizontal" ? "ArrowRight" : "ArrowDown";
          if (e.key !== prevKey && e.key !== nextKey) return;
          const el = groupRef.current;
          if (!el) return;
          const radios = Array.from(
            el.querySelectorAll<HTMLButtonElement>(
              'button[role="radio"]:not(:disabled)'
            )
          );
          if (radios.length === 0) return;
          e.preventDefault();
          const idx = radios.indexOf(
            document.activeElement as HTMLButtonElement
          );
          const delta = e.key === nextKey ? 1 : -1;
          const nextIdx =
            idx < 0 ? 0 : (idx + delta + radios.length) % radios.length;
          const target = radios[nextIdx];
          target?.focus();
          target?.click();
        }}
        className={cn(
          "flex",
          orientation === "horizontal"
            ? "flex-row flex-wrap items-center gap-5"
            : "flex-col items-start gap-2",
          className
        )}
        {...rest}
      >
        {children}
      </div>
    </RadioGroupContext.Provider>
  );
}

export interface LiquidGlassRadioProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "onSelect" | "children"
  > {
  /** Value identifying this radio inside a LiquidGlassRadioGroup. */
  value?: string;
  /** Standalone selected state (ignored when inside LiquidGlassRadioGroup with a value). */
  checked?: boolean;
  /** Called when this radio is selected. */
  onSelect?: () => void;
  /** Label text or node rendered beside the radio. */
  label?: React.ReactNode;
  /** Alias for label. */
  children?: React.ReactNode;
  /** Accent color (overrides group accentColor). */
  accentColor?: string;
  /** Well size in px (overrides group size). */
  size?: number;
}

export function LiquidGlassRadio({
  value,
  checked: standaloneChecked,
  onSelect,
  label,
  children,
  accentColor: propAccentColor,
  size: propSize,
  disabled: propDisabled = false,
  className,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerEnter,
  onPointerLeave,
  ...rest
}: LiquidGlassRadioProps) {
  const group = useContext(RadioGroupContext);
  const isSelected =
    group && value !== undefined
      ? group.value === value
      : Boolean(standaloneChecked);
  const isDisabled = propDisabled || Boolean(group?.disabled);
  const accentColor = propAccentColor ?? group?.accentColor ?? "#007AFF";
  const size = propSize ?? group?.size ?? 22;

  const labelId = useId();
  const wellRef = useRef<HTMLSpanElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackRef = useRef<HTMLSpanElement | null>(null);
  const dotRef = useRef<HTMLSpanElement | null>(null);
  const snapRef = useRef<HTMLCanvasElement | null>(null);

  const springRef = useRef<SpringState | null>(null);
  const pressRef = useRef<PressController | null>(null);
  const interactionRef = useRef({
    held: false,
    hovered: false,
    px: 0,
    py: 0,
    cursorX: 0,
    cursorY: 0,
    cursorActive: false,
  });

  const cfgRef = useRef({
    selected: isSelected,
    disabled: isDisabled,
    size,
    accentColor,
    wake: () => {},
    markDirty: () => {},
  });

  useEffect(() => {
    const cfg = cfgRef.current;
    cfg.selected = isSelected;
    cfg.disabled = isDisabled;
    cfg.size = size;
    cfg.accentColor = accentColor;
    cfg.wake();
  });

  useEffect(() => {
    const cfg = cfgRef.current;
    if (!springRef.current) {
      springRef.current = createSpring(cfg.selected ? 1 : 0);
    }
    if (!pressRef.current) {
      pressRef.current = new PressController();
    }
    const spring = springRef.current;
    const press = pressRef.current;
    const lightTracker = createLightTracker();

    let cancelled = false;
    let raf = 0;
    let last = 0;
    let backdropDirty = true;
    let surface: AnyGlassSurface | null = null;
    let surfaceReady = false;
    let prevRectKey = "";
    let wasNearCursor = false;

    const wake = () => {
      if (!raf && !cancelled) raf = requestAnimationFrame(draw);
    };
    const markDirty = () => {
      backdropDirty = true;
      wake();
    };
    cfg.wake = wake;
    cfg.markDirty = markDirty;

    const draw = (now: number) => {
      raf = 0;
      if (cancelled) return;

      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;

      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const well = wellRef.current;
      const canvas = canvasRef.current;
      if (!well) return;

      const b = cfg.size;
      const rect = well.getBoundingClientRect();
      const inter = interactionRef.current;

      // Exact rust-glass checkbox.rs Radio: PressEffect strength 0.8, selected spring (0.34, 0.55).
      const gel = press.step({
        x: rect.left,
        y: rect.top,
        width: b,
        height: b,
        held: inter.held && !cfg.disabled,
        hovered: inter.hovered && !cfg.disabled,
        pointer: [inter.px, inter.py],
        strength: reduced ? 0 : 0.8,
        pull: false,
        dt,
      });

      const movingOn = stepSpringState(
        spring,
        cfg.selected ? 1 : 0,
        reduced ? 0.1 : 0.34,
        reduced ? 1 : 0.55,
        dt,
        0.002
      );

      const t = spring.value;
      const tClamped = clamp(t, 0, 1);
      const pressAmount = Math.max(0, gel.amount);
      const boxSize = b * (1 + 0.12 * pressAmount);

      // Inner white dot pops with spring overshoot (8.5 * t from rust-glass).
      if (dotRef.current) {
        const dotDiameter = Math.max(0, (8.5 / 22) * b * t);
        dotRef.current.style.width = `${dotDiameter.toFixed(2)}px`;
        dotRef.current.style.height = `${dotDiameter.toFixed(2)}px`;
        dotRef.current.style.opacity = tClamped.toFixed(4);
      }

      const accent = parseCssColorRgba(cfg.accentColor) ?? DEFAULT_ACCENT;

      if (fallbackRef.current) {
        const fb = fallbackRef.current;
        if (surfaceReady) {
          fb.style.display = "none";
        } else {
          fb.style.display = "block";
          fb.style.transform = `scale(${(boxSize / b).toFixed(4)})`;
          fb.style.backgroundColor =
            tClamped > 0.01
              ? `rgba(${Math.round(accent[0] * 255)}, ${Math.round(accent[1] * 255)}, ${Math.round(accent[2] * 255)}, ${(0.92 * tClamped).toFixed(3)})`
              : "";
        }
      }

      let lightMoving = false;
      let adaptMoving = false;

      if (surfaceReady && surface && canvas) {
        const cw = b + WELL_PAD * 2;
        const ch = b + WELL_PAD * 2;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const pw = Math.max(1, Math.round(cw * dpr));
        const ph = Math.max(1, Math.round(ch * dpr));

        canvas.style.left = `${-WELL_PAD}px`;
        canvas.style.top = `${-WELL_PAD}px`;
        canvas.style.width = `${cw}px`;
        canvas.style.height = `${ch}px`;
        let resized = false;
        if (canvas.width !== pw || canvas.height !== ph) {
          canvas.width = pw;
          canvas.height = ph;
          resized = true;
        }

        const rectKey = `${Math.round(rect.left * 2)},${Math.round(rect.top * 2)}`;
        if (rectKey !== prevRectKey) {
          prevRectKey = rectKey;
          backdropDirty = true;
        }

        const shapeX = WELL_PAD + (b - boxSize) * 0.5;
        const shapeY = WELL_PAD + (b - boxSize) * 0.5;

        if (resized || backdropDirty) {
          backdropDirty = false;
          let snap = snapRef.current;
          if (!snap) {
            snap = document.createElement("canvas");
            snapRef.current = snap;
          }
          captureDomSnapshot(snap, {
            left: rect.left - WELL_PAD,
            top: rect.top - WELL_PAD,
            width: cw,
            height: ch,
            dpr,
            exclude: [well, canvas],
            onStale: markDirty,
          });
          surface.uploadBackdrop(snap, [
            shapeX * dpr,
            shapeY * dpr,
            (shapeX + boxSize) * dpr,
            (shapeY + boxSize) * dpr,
          ]);
        }

        const nearCursor =
          inter.cursorActive &&
          inter.cursorX >= rect.left - 160 &&
          inter.cursorX <= rect.right + 160 &&
          inter.cursorY >= rect.top - 160 &&
          inter.cursorY <= rect.bottom + 160;

        lightMoving = stepLightTracker(
          lightTracker,
          rect.left + b * 0.5,
          rect.top + b * 0.5,
          inter.cursorX,
          inter.cursorY,
          nearCursor && !reduced,
          dt
        );

        const isDark = document.documentElement.classList.contains("dark");
        const preset: GlassMaterialPreset = {
          ...MATERIAL_REGULAR,
          refraction: 8,
          depth: 7,
          shadow: MATERIAL_REGULAR.shadow * 0.8,
          shadowRadius: 6,
          shadowY: 2,
          darkEdge: 0.24,
          tint:
            tClamped > 0.002
              ? [accent[0], accent[1], accent[2], 0.92 * tClamped]
              : null,
        };

        const res = surface.render(
          pw,
          ph,
          {
            material: "tinted",
            preset,
            dpr,
            blur: 0.35,
            refractionLevel: 1,
            specularOpacity: 0.55,
            specularSaturation: 6,
            fuse: 0,
            pressAmount,
            initialDark: isDark,
            adaptive: true,
            opacity: 1,
            cursorDir: [lightTracker.x, lightTracker.y],
            cursorMix: lightTracker.mix,
            timeSec: now * 0.001,
            dtSec: dt,
          },
          [
            {
              x: shapeX,
              y: shapeY,
              width: boxSize,
              height: boxSize,
              radius: "capsule",
            },
          ]
        );
        adaptMoving = res.moving;
      }

      if (movingOn || gel.moving || lightMoving || adaptMoving) {
        raf = requestAnimationFrame(draw);
      } else {
        last = 0;
      }
    };

    const onPointerMoveWin = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const inter = interactionRef.current;
      inter.cursorX = e.clientX;
      inter.cursorY = e.clientY;
      inter.cursorActive = true;
      const well = wellRef.current;
      if (!well) return;
      const r = well.getBoundingClientRect();
      const near =
        e.clientX >= r.left - 160 &&
        e.clientX <= r.right + 160 &&
        e.clientY >= r.top - 160 &&
        e.clientY <= r.bottom + 160;
      if (near || wasNearCursor) {
        wasNearCursor = near;
        wake();
      }
    };

    const onPointerUpWin = () => {
      if (!interactionRef.current.held) return;
      interactionRef.current.held = false;
      wake();
    };

    const onPointerLeaveDoc = () => {
      interactionRef.current.cursorActive = false;
      if (wasNearCursor) {
        wasNearCursor = false;
        wake();
      }
    };

    const mo = new MutationObserver(markDirty);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });

    window.addEventListener("pointermove", onPointerMoveWin, { passive: true });
    window.addEventListener("pointerup", onPointerUpWin, true);
    window.addEventListener("pointercancel", onPointerUpWin, true);
    document.addEventListener("pointerleave", onPointerLeaveDoc);
    window.addEventListener("scroll", markDirty, true);
    window.addEventListener("resize", markDirty);

    if (isGlassGpuSupported()) {
      void ensureGlassRuntime().then((rt) => {
        if (cancelled || !rt || !canvasRef.current) return;
        const created = rt.createSurface(canvasRef.current);
        if (!created) return;
        surface = created;
        surfaceReady = true;
        backdropDirty = true;
        wake();
      });
    }

    wake();

    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener("pointermove", onPointerMoveWin);
      window.removeEventListener("pointerup", onPointerUpWin, true);
      window.removeEventListener("pointercancel", onPointerUpWin, true);
      document.removeEventListener("pointerleave", onPointerLeaveDoc);
      window.removeEventListener("scroll", markDirty, true);
      window.removeEventListener("resize", markDirty);
      surface?.destroy();
      surface = null;
    };
  }, []);

  const content = label ?? children;

  return (
    // biome-ignore lint/a11y/useSemanticElements: custom canvas glass radio
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      aria-labelledby={content ? labelId : undefined}
      disabled={isDisabled}
      onClick={(e) => {
        onClick?.(e);
        if (isDisabled) return;
        if (group && value !== undefined) {
          group.setValue(value);
        }
        onSelect?.();
      }}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (isDisabled || e.button !== 0) return;
        interactionRef.current.held = true;
        interactionRef.current.px = e.clientX;
        interactionRef.current.py = e.clientY;
        cfgRef.current.wake();
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        interactionRef.current.px = e.clientX;
        interactionRef.current.py = e.clientY;
      }}
      onPointerUp={(e) => {
        onPointerUp?.(e);
        interactionRef.current.held = false;
        cfgRef.current.wake();
      }}
      onPointerCancel={(e) => {
        onPointerCancel?.(e);
        interactionRef.current.held = false;
        cfgRef.current.wake();
      }}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        if (e.pointerType === "mouse") {
          interactionRef.current.hovered = true;
        }
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        interactionRef.current.hovered = false;
      }}
      className={cn(
        "group inline-flex min-h-7 cursor-pointer items-center gap-[9px] text-[15px] leading-snug text-neutral-900 select-none outline-none focus-visible:[&_[data-glass-well]]:ring-2 focus-visible:[&_[data-glass-well]]:ring-[#3291FF] focus-visible:[&_[data-glass-well]]:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 dark:text-white",
        className
      )}
      {...rest}
    >
      <span
        ref={wellRef}
        data-glass-well=""
        className="relative inline-flex shrink-0 items-center justify-center rounded-full"
        style={{ width: `${size}px`, height: `${size}px` }}
      >
        <canvas ref={canvasRef} className="pointer-events-none absolute" />

        <span
          ref={fallbackRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full bg-black/[0.08] shadow-[0_2px_6px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.6)] ring-1 ring-black/15 backdrop-blur-md dark:bg-white/[0.12] dark:shadow-[0_2px_6px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] dark:ring-white/20"
        />

        <span
          ref={dotRef}
          aria-hidden="true"
          className="pointer-events-none relative z-10 rounded-full bg-white"
          style={{ width: "0px", height: "0px", opacity: 0 }}
        />
      </span>

      {content ? <span id={labelId}>{content}</span> : null}
    </button>
  );
}
