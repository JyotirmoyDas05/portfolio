"use client";

import { cn } from "cn";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useSound } from "@/hooks/use-sound";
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
  stepLightTracker,
  ThumbController,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

const SLIDER_WIDTH = 160;
const SLIDER_HEIGHT = 67;
const THUMB_WIDTH = 146;
const THUMB_HEIGHT = 92;
const THUMB_REST_SCALE = 0.65;
const THUMB_ACTIVE_SCALE = 0.9;
const REST_W = THUMB_WIDTH * THUMB_REST_SCALE;
const REST_H = THUMB_HEIGHT * THUMB_REST_SCALE;
const LIFTED_W = THUMB_WIDTH * THUMB_ACTIVE_SCALE;
const LIFTED_H = THUMB_HEIGHT * THUMB_ACTIVE_SCALE;
const PAD = (SLIDER_HEIGHT - REST_H) * 0.5;
const X0 = PAD + REST_W * 0.5;
const X1 = SLIDER_WIDTH - PAD - REST_W * 0.5;
const MID = (X0 + X1) * 0.5;
const SCALE_K = clamp(REST_H / 24, 1, 3);
const OVER_LIMIT = 5 * SCALE_K;
const CANVAS_PAD_X = Math.ceil(LIFTED_W * 0.35 + OVER_LIMIT + 26 * SCALE_K);
const CANVAS_PAD_Y = Math.ceil(LIFTED_H * 0.3 + 28 * SCALE_K);
const CANVAS_W = SLIDER_WIDTH + CANVAS_PAD_X * 2;
const CANVAS_H = SLIDER_HEIGHT + CANVAS_PAD_Y * 2;

const WHITE_RGBA: RgbaTuple = [1, 1, 1, 1];
const DEFAULT_OFF_RGBA: RgbaTuple = [0.58, 0.58, 0.62, 0.47];
const DEFAULT_ON_RGBA: RgbaTuple = [0.23, 0.75, 0.31, 0.93];

function toCssRgba(rgba: RgbaTuple, alphaMul = 1): string {
  const r = Math.round(clamp(rgba[0], 0, 1) * 255);
  const g = Math.round(clamp(rgba[1], 0, 1) * 255);
  const b = Math.round(clamp(rgba[2], 0, 1) * 255);
  const a = clamp(rgba[3] * alphaMul, 0, 1);
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(4)})`;
}

function mixCssRgba(a: RgbaTuple, b: RgbaTuple, t: number): string {
  const u = clamp(t, 0, 1);
  return toCssRgba([
    lerp(a[0], b[0], u),
    lerp(a[1], b[1], u),
    lerp(a[2], b[2], u),
    lerp(a[3], b[3], u),
  ]);
}

export interface LiquidGlassSwitchProps {
  /** Controlled checked state of the switch. */
  checked?: boolean;

  /** Initial state of the switch when uncontrolled. @default false */
  defaultChecked?: boolean;

  /** Callback triggered when the switch state changes. */
  onChange?: (checked: boolean) => void;

  /** Whether to play the toggle sound effect. @default true */
  soundEnabled?: boolean;

  /** Whether to show a toast notification when switched on. @default false */
  toastEnabled?: boolean;

  /** Custom message to display in the toast notification. @default "Enabled" */
  toastMessage?: string;

  /** Whether the switch is disabled. @default false */
  disabled?: boolean;

  /** Additional CSS classes to apply to the switch. */
  className?: string;

  /** Color of the thumb/handle when not pressed. @default "rgba(255, 255, 255, 1)" */
  thumbColor?: string;

  /** Background color of the track when OFF. @default "#94949F77" */
  trackColorOff?: string;

  /** Background color of the track when ON. @default "#3BBF4EEE" */
  trackColorOn?: string;

  /** Blur level for the lifted glass lens in points. @default 0.2 */
  blur?: number;

  /** Opacity of the specular highlight. @default 0.5 */
  specularOpacity?: number;

  /** Saturation multiplier for the specular highlight. @default 6 */
  specularSaturation?: number;

  /** Base refraction level (controls magnification intensity). @default 1 */
  refractionLevel?: number;

  /** Motion liquidity from 0 (rigid) to 1 (extra stretch and wobble). @default 0.5 */
  liquidity?: number;
}

/**
 * A liquid glass switch with rust-glass thumb spring physics and WebGPU/WebGL2 refraction.
 */
export const LiquidGlassSwitch: React.FC<LiquidGlassSwitchProps> = ({
  checked: controlledChecked,
  defaultChecked = false,
  onChange,
  soundEnabled = true,
  toastEnabled = false,
  toastMessage = "Enabled",
  disabled = false,
  className,
  thumbColor = "rgba(255, 255, 255, 1)",
  trackColorOff = "#94949F77",
  trackColorOn = "#3BBF4EEE",
  blur = 0.2,
  specularOpacity = 0.5,
  specularSaturation = 6,
  refractionLevel = 1,
  liquidity = 0.5,
}) => {
  const isControlled = controlledChecked !== undefined;
  const initialChecked = Boolean(
    isControlled ? controlledChecked : defaultChecked
  );

  const [checkedState, setCheckedState] = useState(initialChecked);
  const [gpuReady, setGpuReady] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const fallbackThumbRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snapRef = useRef<HTMLCanvasElement | null>(null);
  const playUnlockSound = useSound("/audio/ui-sounds/unlock.wav");

  const thumbCtrlRef = useRef<ThumbController | null>(null);

  const checkedRef = useRef(initialChecked);
  const heldRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const originXRef = useRef(0);
  const grabOffRef = useRef(0);
  const dragTargetRef = useRef<number | null>(null);

  const cfgRef = useRef({
    thumbColor,
    trackColorOff,
    trackColorOn,
    blur,
    specularOpacity,
    specularSaturation,
    refractionLevel,
    liquidity,
    soundEnabled,
    toastEnabled,
    toastMessage,
    onChange,
    playUnlockSound,
    wake: () => {},
    markDirty: () => {},
  });

  useEffect(() => {
    const cfg = cfgRef.current;
    cfg.thumbColor = thumbColor;
    cfg.trackColorOff = trackColorOff;
    cfg.trackColorOn = trackColorOn;
    cfg.blur = blur;
    cfg.specularOpacity = specularOpacity;
    cfg.specularSaturation = specularSaturation;
    cfg.refractionLevel = refractionLevel;
    cfg.liquidity = liquidity;
    cfg.soundEnabled = soundEnabled;
    cfg.toastEnabled = toastEnabled;
    cfg.toastMessage = toastMessage;
    cfg.onChange = onChange;
    cfg.playUnlockSound = playUnlockSound;
    cfg.wake();
  });

  useEffect(() => {
    if (!isControlled) return;
    const next = Boolean(controlledChecked);
    if (next !== checkedRef.current) {
      checkedRef.current = next;
      const ctrl = thumbCtrlRef.current;
      if (ctrl && ctrl.lift.value < 0.3) ctrl.lift.value = 0.31;
      cfgRef.current.wake();
    }
  }, [controlledChecked, isControlled]);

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
      ctrl.reset(checkedRef.current ? X1 : X0);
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
      const dragTarget = dragTargetRef.current;
      const dragging = dragTarget !== null;
      const target = dragging ? dragTarget : checkedRef.current ? X1 : X0;
      const follow = dragging
        ? { response: 0.14, damping: 0.9 }
        : { response: 0.32, damping: 0.8 };

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      const frame = ctrl.step({
        target,
        follow,
        raised: heldRef.current,
        restW: REST_W,
        restH: REST_H,
        liftedW: LIFTED_W,
        liftedH: LIFTED_H,
        dt,
        liquidity: c.liquidity,
        reduceMotion: reducedMotion,
      });

      const px = ctrl.pos.value;
      const cy = SLIDER_HEIGHT * 0.5;
      const progress = clamp((px - X0) / (X1 - X0), 0, 1);
      const offRgba = parseCssColorRgba(c.trackColorOff) ?? DEFAULT_OFF_RGBA;
      const onRgba = parseCssColorRgba(c.trackColorOn) ?? DEFAULT_ON_RGBA;
      root.style.backgroundColor = mixCssRgba(offRgba, onRgba, progress);

      const knob = parseCssColorRgba(c.thumbColor) ?? WHITE_RGBA;
      const t = clamp(frame.lift, 0, 1);
      const tintAlpha = knob[3] * Math.max(0, 1 - t * 1.35) ** 1.2;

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
              ? `0 ${4 + 4 * t}px ${18 + 10 * t}px rgba(0,0,0,${(0.14 + 0.08 * t).toFixed(3)}), inset 0 0 0 1px rgba(255,255,255,${(0.35 + 0.25 * t).toFixed(3)})`
              : "0 4px 16px rgba(0,0,0,0.12)";
        }
      }

      let lightMoving = false;
      let adaptMoving = false;

      if (surfaceReady && surface && canvasRef.current) {
        const canvas = canvasRef.current;
        const rect = root.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
          const pw = Math.max(1, Math.round(CANVAS_W * dpr));
          const ph = Math.max(1, Math.round(CANVAS_H * dpr));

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

          const shapeX = CANVAS_PAD_X + px - frame.width * 0.5;
          const shapeY = CANVAS_PAD_Y + cy - frame.height * 0.5;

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
              left: rect.left - CANVAS_PAD_X,
              top: rect.top - CANVAS_PAD_Y,
              width: CANVAS_W,
              height: CANVAS_H,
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
          const preset = buildThumbMaterial(frame.lift, knob, SCALE_K, c.blur);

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

  const commitChecked = useCallback(
    (next: boolean, wasChecked: boolean) => {
      if (next === wasChecked) return;
      const c = cfgRef.current;
      if (!isControlled) {
        checkedRef.current = next;
        setCheckedState(next);
      }
      const ctrl = thumbCtrlRef.current;
      if (ctrl && ctrl.lift.value < 0.3) ctrl.lift.value = 0.31;
      if (next) {
        if (c.soundEnabled) c.playUnlockSound();
        if (c.toastEnabled) toast.success(c.toastMessage);
      }
      c.onChange?.(next);
      c.wake();
    },
    [isControlled]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.button !== 0) return;
      const rect = rootRef.current?.getBoundingClientRect();
      const ctrl = thumbCtrlRef.current;
      if (!rect || !ctrl) return;
      e.preventDefault();
      heldRef.current = true;
      pointerIdRef.current = e.pointerId;
      originXRef.current = e.clientX;
      dragTargetRef.current = null;
      const localX = e.clientX - rect.left;
      grabOffRef.current =
        Math.abs(localX - ctrl.pos.value) < OVER_LIMIT * 2.5
          ? localX - ctrl.pos.value
          : 0;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      cfgRef.current.wake();
    },
    [disabled]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!heldRef.current || e.pointerId !== pointerIdRef.current) return;
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const moved = Math.abs(e.clientX - originXRef.current) > 3;
      if (!moved) {
        dragTargetRef.current = null;
      } else {
        const x = e.clientX - rect.left - grabOffRef.current;
        const clamped = clamp(x, X0, X1);
        dragTargetRef.current = clamped + rubberBand(x - clamped, OVER_LIMIT);
      }
      cfgRef.current.wake();
    },
    []
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!heldRef.current || e.pointerId !== pointerIdRef.current) return;
      const ctrl = thumbCtrlRef.current;
      const moved = Math.abs(e.clientX - originXRef.current) > 4;
      heldRef.current = false;
      pointerIdRef.current = null;
      dragTargetRef.current = null;
      if (e.type === "pointerup" && ctrl) {
        const wasChecked = checkedRef.current;
        const next = moved ? ctrl.pos.value > MID : !wasChecked;
        commitChecked(next, wasChecked);
      }
      cfgRef.current.wake();
    },
    [commitChecked]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        const wasChecked = checkedRef.current;
        commitChecked(!wasChecked, wasChecked);
      }
    },
    [commitChecked, disabled]
  );

  const initialPos = initialChecked ? X1 : X0;
  const initialKnob = parseCssColorRgba(thumbColor) ?? WHITE_RGBA;
  const initialTrack = initialChecked ? trackColorOn : trackColorOff;

  return (
    <div
      ref={rootRef}
      role="switch"
      tabIndex={disabled ? -1 : 0}
      aria-checked={isControlled ? Boolean(controlledChecked) : checkedState}
      aria-disabled={disabled || undefined}
      className={cn(
        "relative isolate inline-block touch-none rounded-full select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500",
        disabled && "pointer-events-none opacity-50",
        className
      )}
      style={{
        width: SLIDER_WIDTH,
        height: SLIDER_HEIGHT,
        backgroundColor: initialTrack,
        cursor: disabled ? "not-allowed" : "pointer",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={fallbackThumbRef}
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          left: initialPos - REST_W * 0.5,
          top: (SLIDER_HEIGHT - REST_H) * 0.5,
          width: REST_W,
          height: REST_H,
          backgroundColor: toCssRgba(initialKnob),
          boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
        }}
      />

      {gpuReady && (
        <canvas
          ref={canvasRef}
          data-glass-webgpu-canvas=""
          className="pointer-events-none absolute z-10"
          style={{
            left: -CANVAS_PAD_X,
            top: -CANVAS_PAD_Y,
            width: CANVAS_W,
            height: CANVAS_H,
          }}
        />
      )}
    </div>
  );
};
