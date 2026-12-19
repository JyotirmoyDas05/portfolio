"use client";

import type * as React from "react";
import { useEffect, useRef, useState } from "react";

import { captureDomSnapshot } from "@/registry/liquid-glass-webgpu/webgpu-dom-snapshot";
import {
  type AnyGlassSurface,
  ensureGlassRuntime,
  type GlassMaterialKind,
  isGlassGpuSupported,
} from "@/registry/liquid-glass-webgpu/webgpu-engine";
import {
  createLightTracker,
  type RgbaTuple,
  stepLightTracker,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

export interface LiquidGlassLensProps {
  hostRef: React.RefObject<HTMLElement | null>;
  material?: GlassMaterialKind;
  tintColor?: RgbaTuple | null;
  tint?: number;
  radius?: number | "capsule";
  blur?: number;
  refractionLevel?: number;
  specularOpacity?: number;
  specularSaturation?: number;
  pressAmount?: number;
  pad?: number;
  live?: boolean;
  adaptive?: boolean;
  exclude?: () => Iterable<Element>;
  onReadyChange?: (ready: boolean) => void;
  className?: string;
}

/**
 * Reusable WebGPU + WebGL2 `rust-glass` lens surface with smooth cursor rim lighting.
 * Mounts an `aria-hidden` padded GPU `<canvas>` behind its host element.
 */
export function LiquidGlassLens({
  hostRef,
  material = "clear",
  tintColor = null,
  tint = 0.25,
  radius = "capsule",
  blur = 0.35,
  refractionLevel = 1,
  specularOpacity = 0.55,
  specularSaturation = 6,
  pressAmount = 0,
  pad = 24,
  live = false,
  adaptive = true,
  exclude,
  onReadyChange,
  className = "",
}: LiquidGlassLensProps) {
  const [gpuReady, setGpuReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapRef = useRef<HTMLCanvasElement | null>(null);

  const cfgRef = useRef({
    material,
    tintColor,
    tint,
    radius,
    blur,
    refractionLevel,
    specularOpacity,
    specularSaturation,
    pressAmount,
    pad,
    live,
    adaptive,
    exclude,
    wake: () => {},
    markDirty: () => {},
  });
  useEffect(() => {
    const cfg = cfgRef.current;
    cfg.material = material;
    cfg.tintColor = tintColor;
    cfg.tint = tint;
    cfg.radius = radius;
    cfg.blur = blur;
    cfg.refractionLevel = refractionLevel;
    cfg.specularOpacity = specularOpacity;
    cfg.specularSaturation = specularSaturation;
    cfg.pressAmount = pressAmount;
    cfg.pad = pad;
    cfg.live = live;
    cfg.adaptive = adaptive;
    cfg.exclude = exclude;
    cfg.wake();
  });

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
    if (!gpuReady) return;
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    const cfg = cfgRef.current;
    let cancelled = false;
    let raf = 0;
    let last = 0;
    let backdropDirty = true;
    let dynamicBackdrop = false;
    let lastSnapAt = 0;
    let surface: AnyGlassSurface | null = null;
    let cursorX = 0;
    let cursorY = 0;
    let cursorActive = false;
    let wasNearCursor = false;
    let prevRectKey = "";
    let snapPhysW = 0;
    let snapPhysH = 0;
    let inView = true;
    const lightTracker = createLightTracker();

    const wake = () => {
      if (!raf && surface && !cancelled && inView) {
        raf = requestAnimationFrame(draw);
      }
    };
    const markDirty = () => {
      backdropDirty = true;
      if (inView) wake();
    };
    cfgRef.current.wake = wake;
    cfgRef.current.markDirty = markDirty;

    const draw = (now: number) => {
      raf = 0;
      if (cancelled || !surface || !inView) return;
      const el = hostRef.current;
      if (!el) return;

      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;

      const cfg = cfgRef.current;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      // Measure CSS layout size (independent of ancestor CSS scale transform)
      const w = Math.max(8, el.offsetWidth || rect.width);
      const h = Math.max(8, el.offsetHeight || rect.height);
      const p = cfg.pad;
      const cw = w + p * 2;
      const ch = h + p * 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const pw = Math.max(1, Math.round(cw * dpr));
      const ph = Math.max(1, Math.round(ch * dpr));

      canvas.style.left = `${-p}px`;
      canvas.style.top = `${-p}px`;
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
      if (
        snapPhysW === 0 ||
        Math.abs(snapPhysW - pw) > 2 ||
        Math.abs(snapPhysH - ph) > 2
      ) {
        backdropDirty = true;
      }

      const rectKey = `${Math.round(rect.left * 2)},${Math.round(rect.top * 2)},${Math.round(rect.width * 2)},${Math.round(rect.height * 2)}`;
      if (rectKey !== prevRectKey) {
        prevRectKey = rectKey;
        backdropDirty = true;
      }

      const wantLive = cfg.live || dynamicBackdrop;
      if (backdropDirty || (wantLive && now - lastSnapAt >= 16)) {
        backdropDirty = false;
        lastSnapAt = now;
        let snap = snapRef.current;
        if (!snap) {
          snap = document.createElement("canvas");
          snapRef.current = snap;
        }
        const scaleX = rect.width / w;
        const scaleY = rect.height / h;
        const snapLeft = rect.left - p * scaleX;
        const snapTop = rect.top - p * scaleY;
        const snapW = cw * scaleX;
        const snapH = ch * scaleY;
        const excludes: Element[] = [el, canvas];
        if (cfg.exclude) {
          for (const ex of cfg.exclude()) excludes.push(ex);
        }
        const snapRes = captureDomSnapshot(snap, {
          left: snapLeft,
          top: snapTop,
          width: Math.max(1, snapW),
          height: Math.max(1, snapH),
          dpr: Math.max(1, pw / Math.max(1, snapW)),
          exclude: excludes,
          onStale: markDirty,
        });
        dynamicBackdrop = snapRes.hasDynamic;
        snapPhysW = Math.max(1, snap.width);
        snapPhysH = Math.max(1, snap.height);
        if (canvas.width !== snapPhysW || canvas.height !== snapPhysH) {
          canvas.width = snapPhysW;
          canvas.height = snapPhysH;
        }
        const probeScaleX = snapPhysW / cw;
        const probeScaleY = snapPhysH / ch;
        surface.uploadBackdrop(snap, [
          p * probeScaleX,
          p * probeScaleY,
          (p + w) * probeScaleX,
          (p + h) * probeScaleY,
        ]);
      }

      const renderW = snapPhysW || pw;
      const renderH = snapPhysH || ph;
      const renderDpr = renderW / cw;

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const lightMoving = stepLightTracker(
        lightTracker,
        rect.left + rect.width * 0.5,
        rect.top + rect.height * 0.5,
        cursorX,
        cursorY,
        cursorActive && !reducedMotion,
        dt
      );

      const isDark = document.documentElement.classList.contains("dark");
      let tintRgba: RgbaTuple | null = cfg.tintColor ?? null;
      if (!tintRgba && cfg.tint > 0.002) {
        tintRgba = isDark
          ? [0.11, 0.11, 0.13, cfg.tint * 0.78]
          : [1, 1, 1, cfg.tint * 0.78];
      }

      const res = surface.render(
        renderW,
        renderH,
        {
          material: cfg.material,
          tintColor: tintRgba,
          dpr: renderDpr,
          blur: cfg.blur,
          refractionLevel: cfg.refractionLevel,
          specularOpacity: cfg.specularOpacity,
          specularSaturation: cfg.specularSaturation,
          fuse: 0,
          initialDark: isDark,
          adaptive: cfg.adaptive,
          pressAmount: cfg.pressAmount,
          pressBend: 0,
          glow: null,
          cursorDir: [lightTracker.x, lightTracker.y],
          cursorMix: lightTracker.mix,
          timeSec: now * 0.001,
          dtSec: dt,
        },
        [
          {
            x: p,
            y: p,
            width: w,
            height: h,
            radius: cfg.radius,
          },
        ]
      );

      if (res.moving || lightMoving || cfg.live || dynamicBackdrop) {
        wake();
      } else {
        last = 0;
      }
    };

    void ensureGlassRuntime().then((rt) => {
      if (cancelled || !rt) return;
      try {
        surface = rt.createSurface(canvas);
        onReadyChange?.(true);
        backdropDirty = true;
        wake();
      } catch {
        surface?.destroy();
        surface = null;
        onReadyChange?.(false);
      }
    });

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      cursorX = e.clientX;
      cursorY = e.clientY;
      cursorActive = true;
      const el = hostRef.current;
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
    io.observe(host);
    const ro = new ResizeObserver(markDirty);
    ro.observe(host);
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

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      onReadyChange?.(false);
      cfg.wake = () => {};
      cfg.markDirty = () => {};
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", markDirty, { capture: true });
      window.removeEventListener("resize", markDirty);
      surface?.destroy();
    };
  }, [gpuReady, hostRef, onReadyChange]);

  if (!gpuReady) return null;

  return (
    <canvas
      ref={canvasRef}
      data-glass-webgpu-canvas=""
      className={`pointer-events-none absolute -z-10 ${className}`}
    />
  );
}
