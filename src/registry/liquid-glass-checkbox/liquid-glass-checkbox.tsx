"use client";

import { cn } from "cn";
import type * as React from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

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
  lerp,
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

export interface LiquidGlassCheckboxProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "onChange" | "children"
  > {
  /** Controlled checked state. */
  checked?: boolean;
  /** Initial checked state in uncontrolled mode. @default false */
  defaultChecked?: boolean;
  /** Called when checked state toggles. */
  onCheckedChange?: (checked: boolean) => void;
  /** Label text or node rendered beside the checkbox. */
  label?: React.ReactNode;
  /** Alias for label. */
  children?: React.ReactNode;
  /** Accent color (any CSS color string) used to fill the checked well. @default "#007AFF" */
  accentColor?: string;
  /** Well size in px. @default 22 */
  size?: number;
}

export function LiquidGlassCheckbox({
  checked: controlledChecked,
  defaultChecked = false,
  onCheckedChange,
  label,
  children,
  accentColor = "#007AFF",
  size = 22,
  disabled = false,
  className,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerEnter,
  onPointerLeave,
  ...rest
}: LiquidGlassCheckboxProps) {
  const [uncontrolledChecked, setUncontrolledChecked] =
    useState(defaultChecked);
  const isControlled = controlledChecked !== undefined;
  const isChecked = isControlled ? controlledChecked : uncontrolledChecked;

  const labelId = useId();
  const wellRef = useRef<HTMLSpanElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackRef = useRef<HTMLSpanElement | null>(null);
  const seg1Ref = useRef<SVGLineElement | null>(null);
  const seg2Ref = useRef<SVGLineElement | null>(null);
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
    checked: isChecked,
    disabled,
    size,
    accentColor,
    wake: () => {},
    markDirty: () => {},
  });

  useEffect(() => {
    const cfg = cfgRef.current;
    cfg.checked = isChecked;
    cfg.disabled = disabled;
    cfg.size = size;
    cfg.accentColor = accentColor;
    cfg.wake();
  });

  const toggle = useCallback(() => {
    if (disabled) return;
    const next = !isChecked;
    if (!isControlled) setUncontrolledChecked(next);
    onCheckedChange?.(next);
  }, [disabled, isChecked, isControlled, onCheckedChange]);

  useEffect(() => {
    const cfg = cfgRef.current;
    if (!springRef.current) {
      springRef.current = createSpring(cfg.checked ? 1 : 0);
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

      // Exact rust-glass checkbox.rs: PressEffect strength 0.8, checked spring (0.32, 0.62).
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
        cfg.checked ? 1 : 0,
        reduced ? 0.1 : 0.32,
        reduced ? 1 : 0.62,
        dt,
        0.002
      );

      const t = spring.value;
      const tClamped = clamp(t, 0, 1);
      const pressAmount = Math.max(0, gel.amount);
      const boxSize = b * (1 + 0.12 * pressAmount);
      const radius = (7 / 22) * b * (boxSize / b);

      // Stroke-by-stroke checkmark exact coordinates from rust-glass checkbox.rs.
      const k = clamp(t * 1.1, 0, 1);
      const cx = b * 0.5;
      const cy = b * 0.5;
      const scale = boxSize / 22;
      const p0x = cx - 5.0 * scale;
      const p0y = cy + 0.4 * scale;
      const p1x = cx - 1.5 * scale;
      const p1y = cy + 4.0 * scale;
      const p2x = cx + 5.2 * scale;
      const p2y = cy - 4.0 * scale;

      const seg1 = seg1Ref.current;
      const seg2 = seg2Ref.current;
      if (seg1 && seg2) {
        if (k > 0.02) {
          const a = Math.min(k / 0.4, 1);
          const b2 = clamp((k - 0.4) / 0.6, 0, 1);
          seg1.setAttribute("x1", p0x.toFixed(2));
          seg1.setAttribute("y1", p0y.toFixed(2));
          seg1.setAttribute("x2", lerp(p0x, p1x, a).toFixed(2));
          seg1.setAttribute("y2", lerp(p0y, p1y, a).toFixed(2));
          seg1.style.opacity = "1";

          if (b2 > 0) {
            seg2.setAttribute("x1", p1x.toFixed(2));
            seg2.setAttribute("y1", p1y.toFixed(2));
            seg2.setAttribute("x2", lerp(p1x, p2x, b2).toFixed(2));
            seg2.setAttribute("y2", lerp(p1y, p2y, b2).toFixed(2));
            seg2.style.opacity = "1";
          } else {
            seg2.style.opacity = "0";
          }
        } else {
          seg1.style.opacity = "0";
          seg2.style.opacity = "0";
        }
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
        // Exact rust-glass check_face material.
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
              radius,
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
    // biome-ignore lint/a11y/useSemanticElements: custom canvas glass checkbox
    <button
      type="button"
      role="checkbox"
      aria-checked={isChecked}
      aria-labelledby={content ? labelId : undefined}
      disabled={disabled}
      onClick={(e) => {
        onClick?.(e);
        toggle();
      }}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (disabled || e.button !== 0) return;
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
        className="relative inline-flex shrink-0 items-center justify-center rounded-[7px]"
        style={{ width: `${size}px`, height: `${size}px` }}
      >
        <canvas ref={canvasRef} className="pointer-events-none absolute" />

        <span
          ref={fallbackRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[7px] bg-black/[0.08] shadow-[0_2px_6px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.6)] ring-1 ring-black/15 backdrop-blur-md dark:bg-white/[0.12] dark:shadow-[0_2px_6px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] dark:ring-white/20"
        />

        <svg
          aria-hidden="true"
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="pointer-events-none relative z-10 overflow-visible"
        >
          <line
            ref={seg1Ref}
            stroke="#ffffff"
            strokeWidth={(2.3 / 22) * size}
            strokeLinecap="round"
            style={{ opacity: 0 }}
          />
          <line
            ref={seg2Ref}
            stroke="#ffffff"
            strokeWidth={(2.3 / 22) * size}
            strokeLinecap="round"
            style={{ opacity: 0 }}
          />
        </svg>
      </span>

      {content ? <span id={labelId}>{content}</span> : null}
    </button>
  );
}
