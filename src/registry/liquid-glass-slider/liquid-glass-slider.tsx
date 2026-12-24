"use client";

import { cn } from "cn";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { captureDomSnapshot } from "@/registry/liquid-glass-webgpu/webgpu-dom-snapshot";
import {
  type AnyGlassSurface,
  ensureGlassRuntime,
  isGlassGpuSupported,
} from "@/registry/liquid-glass-webgpu/webgpu-engine";
import {
  buildThumbMaterial,
  clamp,
  createLightTracker,
  lerp,
  parseCssColorRgba,
  type RgbaTuple,
  rubberBand,
  smoothstep,
  stepLightTracker,
  ThumbController,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

export type LiquidGlassSliderSize = "sm" | "md" | "lg";

const SLIDER_SIZES: Record<
  LiquidGlassSliderSize,
  {
    sliderHeight: number;
    thumbWidth: number;
    thumbHeight: number;
    bezelWidth: number;
  }
> = {
  sm: {
    sliderHeight: 6,
    thumbWidth: 48,
    thumbHeight: 32,
    bezelWidth: 10,
  },
  md: {
    sliderHeight: 14,
    thumbWidth: 90,
    thumbHeight: 60,
    bezelWidth: 16,
  },
  lg: {
    sliderHeight: 18,
    thumbWidth: 112,
    thumbHeight: 74,
    bezelWidth: 20,
  },
};

const SCALE_REST = 0.6;
const WHITE_RGBA: RgbaTuple = [1, 1, 1, 1];

function toCssRgba(rgba: RgbaTuple, alphaMul = 1): string {
  const r = Math.round(clamp(rgba[0], 0, 1) * 255);
  const g = Math.round(clamp(rgba[1], 0, 1) * 255);
  const b = Math.round(clamp(rgba[2], 0, 1) * 255);
  const a = clamp(rgba[3] * alphaMul, 0, 1);
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(4)})`;
}

export interface LiquidGlassSliderProps {
  /** Current value of the slider (controlled mode). */
  value?: number;

  /** Default value of the slider (uncontrolled mode). @default 10 */
  defaultValue?: number;

  /** Minimum value of the slider. @default 0 */
  min?: number;

  /** Maximum value of the slider. @default 100 */
  max?: number;

  /** Step size for value changes. @default 1 */
  step?: number;

  /** Callback triggered when the slider value changes. */
  onChange?: (value: number) => void;

  /** Callback triggered when dragging starts. */
  onDragStart?: () => void;

  /** Callback triggered when dragging ends. */
  onDragEnd?: () => void;

  /** Additional CSS classes. */
  className?: string;

  /** Size preset controlling track height and thumb dimensions. @default "md" */
  size?: LiquidGlassSliderSize;

  /** Width of the slider track in pixels. @default 330 */
  width?: number;

  /** Color of the track fill (progress portion). @default "#0377F7" */
  fillColor?: string;

  /** Color of the track background. @default "#89898F66" */
  trackColor?: string;

  /** Color of the thumb when not pressed. @default "rgba(255, 255, 255, 1)" */
  thumbColor?: string;

  /** Whether the slider is disabled. @default false */
  disabled?: boolean;

  /** Blur level for the lifted glass lens in points. @default 0 */
  blur?: number;

  /** Opacity of the specular highlight. @default 0.4 */
  specularOpacity?: number;

  /** Saturation multiplier for the specular highlight. @default 7 */
  specularSaturation?: number;

  /** Base refraction level (controls magnification intensity). @default 1 */
  refractionLevel?: number;

  /** Motion liquidity from 0 (rigid) to 1 (extra stretch and wobble). @default 0.5 */
  liquidity?: number;
}

/**
 * A liquid glass slider with rust-glass thumb spring physics and WebGPU/WebGL2 refraction.
 */
export const LiquidGlassSlider: React.FC<LiquidGlassSliderProps> = ({
  value: controlledValue,
  defaultValue = 10,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  onDragStart,
  onDragEnd,
  className,
  size = "md",
  width = 330,
  fillColor = "#0377F7",
  trackColor = "#89898F66",
  thumbColor = "rgba(255, 255, 255, 1)",
  disabled = false,
  blur = 0,
  specularOpacity = 0.4,
  specularSaturation = 7,
  refractionLevel = 1,
  liquidity = 0.5,
}) => {
  const isControlled = controlledValue !== undefined;
  const span = Math.max(1e-6, max - min);
  const initialVal = clamp(
    isControlled ? controlledValue : defaultValue,
    min,
    max
  );

  const [gpuReady, setGpuReady] = useState(false);
  const [displayValue, setDisplayValue] = useState(initialVal);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);

  const { sliderHeight, thumbWidth, thumbHeight } = SLIDER_SIZES[size];
  const effectiveWidth =
    measuredWidth !== null
      ? Math.max(thumbWidth, Math.min(width, measuredWidth))
      : width;
  const restW = thumbWidth * SCALE_REST;
  const restH = thumbHeight * SCALE_REST;
  const liftedW = thumbWidth;
  const liftedH = thumbHeight;
  const x0 = restW * 0.5;
  const x1 = Math.max(x0, effectiveWidth - restW * 0.5);
  const k = clamp(restH / 24, 1, 3);
  const opticsK = Math.max(0.8, restH / 24);
  const overLimit = 10 * k;
  const padX = Math.ceil(liftedW * 0.35 + overLimit + 40 * k);
  const padY = Math.ceil(liftedH * 0.35 + 40 * k);
  const cssW = effectiveWidth + padX * 2;
  const cssH = thumbHeight + padY * 2;

  const toX = useCallback(
    (v: number) => x0 + (x1 - x0) * clamp((v - min) / span, 0, 1),
    [min, span, x0, x1]
  );

  const rootRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const fallbackThumbRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snapRef = useRef<HTMLCanvasElement | null>(null);

  const thumbCtrlRef = useRef<ThumbController | null>(null);

  const valueRef = useRef(initialVal);
  const lastEmittedRef = useRef(initialVal);
  const heldRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const grabRef = useRef(0);
  const overRef = useRef(0);
  const prevLayoutRef = useRef(`${effectiveWidth}:${size}`);
  const prevColorsRef = useRef(`${fillColor}:${trackColor}`);

  const cfgRef = useRef({
    min,
    max,
    span,
    step,
    width: effectiveWidth,
    sliderHeight,
    restW,
    restH,
    liftedW,
    liftedH,
    x0,
    x1,
    opticsK,
    padX,
    padY,
    cssW,
    cssH,
    thumbColor,
    blur,
    specularOpacity,
    specularSaturation,
    refractionLevel,
    liquidity,
    onChange,
    onDragStart,
    onDragEnd,
    toX,
    wake: () => {},
    markDirty: () => {},
  });

  useEffect(() => {
    const cfg = cfgRef.current;
    cfg.min = min;
    cfg.max = max;
    cfg.span = span;
    cfg.step = step;
    cfg.width = effectiveWidth;
    cfg.sliderHeight = sliderHeight;
    cfg.restW = restW;
    cfg.restH = restH;
    cfg.liftedW = liftedW;
    cfg.liftedH = liftedH;
    cfg.x0 = x0;
    cfg.x1 = x1;
    cfg.opticsK = opticsK;
    cfg.padX = padX;
    cfg.padY = padY;
    cfg.cssW = cssW;
    cfg.cssH = cssH;
    cfg.thumbColor = thumbColor;
    cfg.blur = blur;
    cfg.specularOpacity = specularOpacity;
    cfg.specularSaturation = specularSaturation;
    cfg.refractionLevel = refractionLevel;
    cfg.liquidity = liquidity;
    cfg.onChange = onChange;
    cfg.onDragStart = onDragStart;
    cfg.onDragEnd = onDragEnd;
    cfg.toX = toX;

    const layoutKey = `${effectiveWidth}:${size}`;
    const colorsKey = `${fillColor}:${trackColor}`;
    if (prevLayoutRef.current !== layoutKey) {
      prevLayoutRef.current = layoutKey;
      if (!heldRef.current) {
        thumbCtrlRef.current?.reset(toX(valueRef.current));
      }
      cfg.markDirty();
    } else if (prevColorsRef.current !== colorsKey) {
      prevColorsRef.current = colorsKey;
      cfg.markDirty();
    } else {
      cfg.wake();
    }
  });

  useEffect(() => {
    if (isControlled && !heldRef.current) {
      const next = clamp(controlledValue, min, max);
      valueRef.current = next;
      lastEmittedRef.current = next;
      cfgRef.current.wake();
    }
  }, [controlledValue, isControlled, min, max]);

  // Shrink track width smoothly on narrow viewports
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const sync = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) {
        setMeasuredWidth((prev) => (prev === next ? prev : next));
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!isGlassGpuSupported()) return;
    let alive = true;
    void ensureGlassRuntime().then((rt) => {
      if (alive && rt) setGpuReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let last = 0;
    let backdropDirty = true;
    let inView = true;
    let surface: AnyGlassSurface | null = null;
    let surfaceReady = false;
    let cursorX = 0;
    let cursorY = 0;
    let cursorActive = false;
    let wasNearCursor = false;
    let prevRectKey = "";
    const lightTracker = createLightTracker();
    const cfg = cfgRef.current;
    let ctrl = thumbCtrlRef.current;
    if (!ctrl) {
      ctrl = new ThumbController();
      ctrl.reset(cfg.toX(valueRef.current));
      thumbCtrlRef.current = ctrl;
    }

    const wake = () => {
      if (!raf && !cancelled && inView) {
        raf = requestAnimationFrame(draw);
      }
    };
    const markDirty = () => {
      backdropDirty = true;
      if (inView) wake();
    };
    cfg.wake = wake;
    cfg.markDirty = markDirty;

    const draw = (now: number) => {
      raf = 0;
      if (cancelled || !inView) return;
      const root = rootRef.current;
      if (!root) return;

      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;

      const c = cfgRef.current;
      const target =
        c.toX(valueRef.current) + (heldRef.current ? overRef.current : 0);
      const coarseStep = c.step > 0 && c.span / c.step <= 20;
      const gap = Math.abs(ctrl.pos.value - target) / Math.max(c.liftedW, 1);
      const follow =
        heldRef.current && !coarseStep
          ? {
              response: 0.085 + 0.16 * smoothstep(0.4, 1.6, gap),
              damping: 0.92,
            }
          : { response: 0.3, damping: 0.82 };

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      const frame = ctrl.step({
        target,
        follow,
        raised: heldRef.current,
        restW: c.restW,
        restH: c.restH,
        liftedW: c.liftedW,
        liftedH: c.liftedH,
        dt,
        liquidity: c.liquidity,
        reduceMotion: reducedMotion,
      });

      const px = ctrl.pos.value;
      const cy = c.liftedH * 0.5;
      const knob = parseCssColorRgba(c.thumbColor) ?? WHITE_RGBA;
      const t = clamp(frame.lift, 0, 1);
      const tintAlpha = knob[3] * Math.max(0, 1 - t * 1.35) ** 1.2;

      if (fillRef.current) {
        fillRef.current.style.width = `${clamp(px, c.sliderHeight, c.width)}px`;
      }

      if (fallbackThumbRef.current) {
        const fb = fallbackThumbRef.current;
        if (surfaceReady) {
          fb.style.display = "none";
        } else {
          fb.style.display = "block";
          fb.style.left = `${px - frame.width * 0.5}px`;
          fb.style.top = `${cy - frame.height * 0.5}px`;
          fb.style.width = `${frame.width}px`;
          fb.style.height = `${frame.height}px`;
          fb.style.backgroundColor = toCssRgba(knob, Math.max(0.08, tintAlpha));
          fb.style.backdropFilter =
            t > 0.05 ? `blur(${lerp(9, c.blur, t)}px)` : "none";
          fb.style.boxShadow =
            t > 0.05
              ? `0 ${2.5 + 2.5 * t}px ${9 + 8 * t}px rgba(0,0,0,${(0.14 + 0.06 * t).toFixed(3)}), inset 0 0 0 1px rgba(255,255,255,${(0.35 + 0.25 * t).toFixed(3)})`
              : "0 3px 10px rgba(0,0,0,0.14)";
        }
      }

      let lightMoving = false;
      let adaptMoving = false;

      if (surfaceReady && surface && canvasRef.current) {
        const canvas = canvasRef.current;
        const rect = root.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
          const pw = Math.max(1, Math.round(c.cssW * dpr));
          const ph = Math.max(1, Math.round(c.cssH * dpr));

          canvas.style.left = `${-c.padX}px`;
          canvas.style.top = `${-c.padY}px`;
          canvas.style.width = `${c.cssW}px`;
          canvas.style.height = `${c.cssH}px`;
          let resized = false;
          if (canvas.width !== pw || canvas.height !== ph) {
            canvas.width = pw;
            canvas.height = ph;
            resized = true;
          }

          const rectKey = `${Math.round(rect.left * 2)},${Math.round(rect.top * 2)},${Math.round(rect.width * 2)},${Math.round(rect.height * 2)}`;
          if (rectKey !== prevRectKey) {
            prevRectKey = rectKey;
            backdropDirty = true;
          }

          const shapeX = c.padX + px - frame.width * 0.5;
          const shapeY = c.padY + cy - frame.height * 0.5;

          if (resized || backdropDirty || !frame.atRest || heldRef.current) {
            backdropDirty = false;
            let snap = snapRef.current;
            if (!snap) {
              snap = document.createElement("canvas");
              snapRef.current = snap;
            }
            const excludes: Element[] = [canvas];
            if (fallbackThumbRef.current) {
              excludes.push(fallbackThumbRef.current);
            }
            captureDomSnapshot(snap, {
              left: rect.left - c.padX,
              top: rect.top - c.padY,
              width: c.cssW,
              height: c.cssH,
              dpr,
              exclude: excludes,
              onStale: markDirty,
            });
            surface.uploadBackdrop(snap, [
              shapeX * dpr,
              shapeY * dpr,
              (shapeX + frame.width) * dpr,
              (shapeY + frame.height) * dpr,
            ]);
          }

          lightMoving = stepLightTracker(
            lightTracker,
            rect.left + rect.width * 0.5,
            rect.top + rect.height * 0.5,
            cursorX,
            cursorY,
            cursorActive && !reducedMotion,
            dt
          );

          const isDark = document.documentElement.classList.contains("dark");
          const preset = buildThumbMaterial(
            frame.lift,
            knob,
            c.opticsK,
            c.blur
          );

          const res = surface.render(
            pw,
            ph,
            {
              material: "clear",
              preset,
              dpr,
              blur: 0.35,
              refractionLevel: c.refractionLevel,
              specularOpacity: c.specularOpacity,
              specularSaturation: c.specularSaturation,
              fuse: 0,
              initialDark: isDark,
              adaptive: false,
              pressAmount: t,
              pressBend: frame.bend,
              glow: null,
              cursorDir: [lightTracker.x, lightTracker.y],
              cursorMix: lightTracker.mix,
              timeSec: now * 0.001,
              dtSec: dt,
            },
            [
              {
                x: shapeX,
                y: shapeY,
                width: frame.width,
                height: frame.height,
                radius: "capsule",
              },
            ]
          );
          adaptMoving = res.moving;
        }
      }

      if (!frame.atRest || heldRef.current || lightMoving || adaptMoving) {
        wake();
      } else {
        last = 0;
      }
    };

    if (gpuReady && canvasRef.current) {
      const canvas = canvasRef.current;
      void ensureGlassRuntime().then((rt) => {
        if (cancelled || !rt) return;
        try {
          surface = rt.createSurface(canvas);
          surfaceReady = true;
          backdropDirty = true;
          wake();
        } catch {
          surface?.destroy();
          surface = null;
          surfaceReady = false;
          wake();
        }
      });
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !surfaceReady) return;
      cursorX = e.clientX;
      cursorY = e.clientY;
      cursorActive = true;
      const el = rootRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < -720 || r.top > window.innerHeight + 720) {
        wasNearCursor = false;
        return;
      }
      const dist = Math.hypot(
        e.clientX - (r.left + r.width * 0.5),
        e.clientY - (r.top + r.height * 0.5)
      );
      const near = dist <= 720;
      if (near || wasNearCursor) {
        wasNearCursor = near;
        wake();
      }
    };
    const onPointerLeave = () => {
      if (!cursorActive) return;
      cursorActive = false;
      wasNearCursor = false;
      wake();
    };

    const root = rootRef.current;
    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView) {
          backdropDirty = true;
          wake();
        }
      },
      { rootMargin: "160px" }
    );
    if (root) io.observe(root);
    const mo = new MutationObserver(markDirty);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("scroll", markDirty, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", markDirty, { passive: true });

    wake();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      cfg.wake = () => {};
      cfg.markDirty = () => {};
      io.disconnect();
      mo.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", markDirty, { capture: true });
      window.removeEventListener("resize", markDirty);
      surface?.destroy();
    };
  }, [gpuReady]);

  const applyValue = useCallback((nextVal: number) => {
    valueRef.current = nextVal;
    if (nextVal !== lastEmittedRef.current) {
      lastEmittedRef.current = nextVal;
      setDisplayValue(nextVal);
      cfgRef.current.onChange?.(nextVal);
    }
    cfgRef.current.wake();
  }, []);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const c = cfgRef.current;
      const x = clientX - rect.left - grabRef.current;
      const clamped = clamp(x, c.x0, c.x1);
      overRef.current = rubberBand(x - clamped, 10 * clamp(c.restH / 24, 1, 3));
      const ratio = clamp((x - c.x0) / Math.max(1, c.x1 - c.x0), 0, 1);
      const raw = c.min + c.span * ratio;
      const stepped =
        c.step > 0
          ? clamp(
              c.min + Math.round((raw - c.min) / c.step) * c.step,
              c.min,
              c.max
            )
          : clamp(raw, c.min, c.max);
      applyValue(stepped);
    },
    [applyValue]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.button !== 0) return;
      e.preventDefault();
      const rect = rootRef.current?.getBoundingClientRect();
      const ctrl = thumbCtrlRef.current;
      if (!rect || !ctrl) return;
      heldRef.current = true;
      pointerIdRef.current = e.pointerId;
      const localX = e.clientX - rect.left;
      const at = ctrl.pos.value;
      grabRef.current = Math.abs(localX - at) < liftedW * 0.6 ? localX - at : 0;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      onDragStart?.();
      updateFromClientX(e.clientX);
    },
    [disabled, liftedW, onDragStart, updateFromClientX]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!heldRef.current || e.pointerId !== pointerIdRef.current) return;
      updateFromClientX(e.clientX);
    },
    [updateFromClientX]
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!heldRef.current || e.pointerId !== pointerIdRef.current) return;
      heldRef.current = false;
      pointerIdRef.current = null;
      overRef.current = 0;
      if (e.type === "pointerup") {
        updateFromClientX(e.clientX);
        overRef.current = 0;
      }
      cfgRef.current.wake();
      onDragEnd?.();
    },
    [onDragEnd, updateFromClientX]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      const c = cfgRef.current;
      const delta = c.step > 0 && c.span / c.step <= 40 ? c.step : c.span / 40;
      let next: number | null = null;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        next = Math.min(c.max, valueRef.current + delta);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        next = Math.max(c.min, valueRef.current - delta);
      } else if (e.key === "Home") {
        next = c.min;
      } else if (e.key === "End") {
        next = c.max;
      }
      if (next === null) return;
      e.preventDefault();
      applyValue(next);
    },
    [applyValue, disabled]
  );

  const initialPos = toX(initialVal);
  const initialKnob = parseCssColorRgba(thumbColor) ?? WHITE_RGBA;

  return (
    <div
      ref={rootRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={
        isControlled ? clamp(controlledValue, min, max) : displayValue
      }
      aria-disabled={disabled || undefined}
      className={cn(
        "relative isolate cursor-grab touch-none rounded-full select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 active:cursor-grabbing",
        disabled && "pointer-events-none cursor-not-allowed opacity-50",
        className
      )}
      style={{
        width: "100%",
        maxWidth: width,
        height: thumbHeight,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onKeyDown={handleKeyDown}
    >
      <div
        style={{
          width: effectiveWidth,
          height: sliderHeight,
          left: 0,
          top: (thumbHeight - sliderHeight) / 2,
          backgroundColor: trackColor,
          borderRadius: sliderHeight / 2,
          position: "absolute",
        }}
      >
        <div
          ref={fillRef}
          style={{
            height: sliderHeight,
            width: clamp(initialPos, sliderHeight, effectiveWidth),
            borderRadius: sliderHeight / 2,
            backgroundColor: fillColor,
          }}
        />
      </div>

      <div
        ref={fallbackThumbRef}
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          left: initialPos - restW * 0.5,
          top: (thumbHeight - restH) * 0.5,
          width: restW,
          height: restH,
          backgroundColor: toCssRgba(initialKnob),
          boxShadow: "0 3px 10px rgba(0,0,0,0.14)",
        }}
      />

      {gpuReady && (
        <canvas
          ref={canvasRef}
          data-glass-webgpu-canvas=""
          className="pointer-events-none absolute z-10"
          style={{
            left: -padX,
            top: -padY,
            width: cssW,
            height: cssH,
          }}
        />
      )}
    </div>
  );
};

export default LiquidGlassSlider;
