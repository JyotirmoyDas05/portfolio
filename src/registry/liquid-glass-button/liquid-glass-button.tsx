"use client";

import { cn } from "cn";
import { useMotionValue } from "motion/react";
import type * as React from "react";
import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { LiquidGlassGroupContext } from "@/registry/liquid-glass-lib/cluster-context";
import {
  RefractionFilter,
  useBackdropUrlFilterSupport,
} from "@/registry/liquid-glass-lib/refraction-filter";
import { captureDomSnapshot } from "@/registry/liquid-glass-webgpu/webgpu-dom-snapshot";
import {
  type AnyGlassSurface,
  ensureGlassRuntime,
  isGlassGpuSupported,
} from "@/registry/liquid-glass-webgpu/webgpu-engine";
import {
  createLightTracker,
  parseCssColorRgba,
  type PressController,
  stepLightTracker,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

const WEBGPU_PAD = 42;

type Spring = { x: number; v: number };

function stepSpring(
  s: Spring,
  target: number,
  omega: number,
  zeta: number,
  dt: number
): boolean {
  const d = s.x - target;
  if (zeta > 0.9995) {
    const b = s.v + omega * d;
    const e = Math.exp(-omega * dt);
    s.x = target + (d + b * dt) * e;
    s.v = (s.v - omega * b * dt) * e;
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const b = (s.v + zeta * omega * d) / wd;
    const e = Math.exp(-zeta * omega * dt);
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    const x = (d * cos + b * sin) * e;
    s.x = target + x;
    s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
  }
  const settled =
    Math.abs(s.x - target) < 5e-4 * Math.max(1, Math.abs(target)) &&
    Math.abs(s.v) < 0.005;
  if (settled) {
    s.x = target;
    s.v = 0;
  }
  return !settled;
}

function rubberBand(offset: number, limit: number, resistance = 0.55) {
  if (!(limit > 0)) return 0;
  return (
    Math.sign(offset) *
    limit *
    (1 - 1 / ((Math.abs(offset) * resistance) / limit + 1))
  );
}

const PRESS_SCALE = 1.08;
const HOVER_SCALE = 1.04;
const MAX_GROW_PX = 6;

const SPRINGS = {
  press: { omega: 16, zeta: 0.6 },
  hoverX: { omega: 17, zeta: 0.42 },
  hoverY: { omega: 12, zeta: 0.34 },
  pullRelease: { omega: 18, zeta: 0.58 },
} as const;

const PULL = {
  smallUntil: 72,
  smallReach: 4,
  smallReachPerPx: 0.15,
  reach: 3,
  reachPerPx: 0.04,
  reachMax: 10,
  resistance: 0.55,
  stretch: 0.5,
  stretchPerSpeed: 7e-5,
  smallStretchMax: 0.2,
  stretchMax: 0.12,
} as const;

export type LiquidGlassButtonMaterial = "clear" | "tinted";
export type LiquidGlassButtonSize = "sm" | "md" | "lg" | "xl";
export type LiquidGlassButtonTempo = "default" | "quick";
export type LiquidGlassRenderer = "auto" | "webgpu" | "svg";

const SWAP_CSS = `
[data-glass-tempo="quick"]{--glass-swap-time:.25s;--glass-swap-ease:cubic-bezier(0.23,1,0.32,1);--glass-letter-time:.25s;--glass-letter-ease:cubic-bezier(0.23,1,0.32,1)}
[data-glass-tempo="default"]{--glass-swap-time:.38s;--glass-swap-ease:cubic-bezier(.2,.8,.2,1);--glass-letter-time:.4s;--glass-letter-ease:ease-out}
@keyframes liquid-glass-in{from{opacity:0;filter:blur(3px);transform:translateY(4px)}}
[data-glass-in]{animation:liquid-glass-in var(--glass-swap-time,.38s) var(--glass-swap-ease,cubic-bezier(.2,.8,.2,1)) both}
@keyframes liquid-glass-letter{from{opacity:0;filter:blur(10px) brightness(0)}}
[data-glass-letter]{animation:liquid-glass-letter var(--glass-letter-time,.4s) var(--glass-letter-ease,ease-out) both;animation-delay:calc(var(--glass-c,0) * .01s)}
@keyframes liquid-glass-fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){[data-glass-in],[data-glass-letter]{animation:liquid-glass-fade .15s ease-out both}}
[data-glass-clustered="true"] [data-glass-plate],[data-glass-clustered="true"] [data-glass-webgpu-canvas]{opacity:0!important;visibility:hidden!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
[data-glass-clustered="true"][data-glass-material="tinted"]{background-color:transparent!important;box-shadow:none!important}
[data-glass-webgpu="true"] [data-glass-plate],[data-glass-webgpu="true"] [data-glass-glow]{opacity:0!important;visibility:hidden!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
[data-glass-webgpu="true"][data-glass-material="tinted"]{background-color:transparent!important;box-shadow:none!important}
`;

function ensureSwapStyles() {
  if (typeof document === "undefined") return;
  if (document.querySelector("style[data-liquid-glass-swap]")) return;
  const el = document.createElement("style");
  el.setAttribute("data-liquid-glass-swap", "");
  el.textContent = SWAP_CSS;
  document.head.appendChild(el);
}

function sameLook(a: React.ReactNode, b: React.ReactNode): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length &&
      a.every((item, i) =>
        sameLook(item as React.ReactNode, b[i] as React.ReactNode)
      )
    );
  }
  if (!isValidElement(a) || !isValidElement(b)) return false;
  if (a.type !== b.type || a.key !== b.key) return false;
  const pa = a.props as Record<string, unknown>;
  const pb = b.props as Record<string, unknown>;
  for (const key of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    const x = pa[key];
    const y = pb[key];
    if (key === "children") {
      if (!sameLook(x as React.ReactNode, y as React.ReactNode)) return false;
    } else if (
      key === "icon" ||
      ((x === null || typeof x !== "object") && typeof x !== "function") ||
      ((y === null || typeof y !== "object") && typeof y !== "function")
    ) {
      if (
        !Object.is(x, y) &&
        !(typeof x === "function" && typeof y === "function")
      ) {
        return false;
      }
    }
  }
  return true;
}

/** Animates changing labels character-by-character from blur and changing icons with a vertical blur rise. */
export function LiquidGlassSwap({ children }: { children?: React.ReactNode }) {
  const [shown, setShown] = useState({ look: children, turn: 0 });
  const many = Array.isArray(children);

  if (!many && !sameLook(shown.look, children)) {
    setShown({ look: children, turn: shown.turn + 1 });
  }

  if (many) {
    const items = Children.toArray(children).map((node, index) => ({
      id:
        isValidElement(node) && node.key != null
          ? String(node.key)
          : `swap-${index}`,
      node,
    }));
    return (
      <>
        {items.map((item) => (
          <LiquidGlassSwap key={item.id}>{item.node}</LiquidGlassSwap>
        ))}
      </>
    );
  }

  if (
    shown.turn === 0 ||
    children === null ||
    children === undefined ||
    typeof children === "boolean"
  ) {
    return <>{children}</>;
  }

  if (typeof children === "string" || typeof children === "number") {
    const text = String(children);
    const letters = Array.from(text).map((char, index) => ({
      id: `${shown.turn}-${index}`,
      index,
      char,
    }));
    return (
      <>
        <span key={shown.turn} aria-hidden="true">
          {letters.map((letter) => (
            <span
              key={letter.id}
              data-glass-letter=""
              style={{ "--glass-c": letter.index } as React.CSSProperties}
            >
              {letter.char}
            </span>
          ))}
        </span>
        <span className="sr-only">{text}</span>
      </>
    );
  }

  return (
    <span key={shown.turn} data-glass-in="" className="inline-flex shrink-0">
      {children}
    </span>
  );
}

export type LiquidGlassButtonProps = {
  ref?: React.Ref<HTMLElement>;
  children?: React.ReactNode;
  /** `"clear"` refracts the backdrop via SVG displacement; `"tinted"` uses your CSS background color. @default "clear" */
  material?: LiquidGlassButtonMaterial;
  size?: LiquidGlassButtonSize;
  icon?: React.ReactNode;
  iconPosition?: "start" | "end";
  /** Clear glass surface tint opacity (0–1). @default 0.35 */
  tint?: number;
  /** Hold and drag: button follows pointer through a rubber band, stretches like gel, and bounces back. @default true */
  pull?: boolean;
  /** Allow this button to melt into neighbouring buttons inside a `LiquidGlassGroup`. @default true */
  melt?: boolean;
  /** `"quick"` speeds up label/icon blur swap transitions (~250ms vs ~400ms). @default "default" */
  tempo?: LiquidGlassButtonTempo;
  /** Optional cluster sub-group key inside a `LiquidGlassGroup`. */
  clusterKey?: string;
  /** Render the glass and physics onto the single child element instead of `<button>`. */
  asChild?: boolean;
  /** SVG blur level inside `RefractionFilter` for clear glass. @default 0.35 */
  blur?: number;
  /** Specular highlight opacity. @default 0.55 */
  specularOpacity?: number;
  /** Specular saturation multiplier. @default 6 */
  specularSaturation?: number;
  /** Base refraction intensity multiplier. @default 1 */
  refractionLevel?: number;
  /** Rendering backend: `"auto"` uses WebGPU when available, `"svg"` forces compositor-native SVG/CSS backdrop. @default "auto" */
  renderer?: LiquidGlassRenderer;
  /** Continuously re-snapshot animated CSS/video backdrops behind the button in WebGPU mode. @default false */
  liveBackdrop?: boolean;
  /** Optional click handler; returning a Promise puts the button in `pending` state until it settles. */
  onClick?: (event: React.MouseEvent<HTMLElement>) => unknown;
  className?: string;
} & Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "className" | "onClick"
>;

const SIZES: Record<LiquidGlassButtonSize, string> = {
  sm: "h-8 gap-1.5 px-4 text-[13px] [&_svg]:size-3.5",
  md: "h-10 gap-2 px-5 text-sm [&_svg]:size-4",
  lg: "h-12 gap-2 px-6 text-[15px] [&_svg]:size-[18px]",
  xl: "h-16 gap-2.5 px-8 text-lg [&_svg]:size-5",
};

export function LiquidGlassButton({
  ref,
  children,
  material = "clear",
  size = "md",
  icon,
  iconPosition = "end",
  tint = 0.35,
  pull = true,
  melt = true,
  tempo,
  clusterKey,
  asChild = false,
  blur = 0.35,
  specularOpacity = 0.55,
  specularSaturation = 6,
  refractionLevel = 1,
  renderer = "auto",
  liveBackdrop = false,
  disabled = false,
  type = "button",
  onClick,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  className = "",
  ...rest
}: LiquidGlassButtonProps) {
  const filterId = useId();
  const groupCtx = useContext(LiquidGlassGroupContext);
  const canUrlRefract = useBackdropUrlFilterSupport();
  const [hostEl, setHostEl] = useState<HTMLElement | null>(null);
  const mergedRef = useCallback(
    (node: HTMLElement | null) => {
      setHostEl(node);
      if (typeof ref === "function") {
        ref(node);
      } else if (ref && typeof ref === "object") {
        (ref as React.MutableRefObject<HTMLElement | null>).current = node;
      }
    },
    [ref]
  );
  const [box, setBox] = useState({ width: 140, height: 48 });
  const [pending, setPending] = useState(false);
  const [webgpuReady, setWebgpuReady] = useState(false);
  const webgpuCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const contentRef = useRef<HTMLSpanElement | null>(null);
  const snapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const scaleRatio = useMotionValue(refractionLevel);
  const clampedTint = Math.max(0, Math.min(1, tint));
  const computedColorRef = useRef<string | null>(null);
  const clusteredRef = useRef(false);

  const live = useRef({
    pull,
    melt,
    disabled: disabled || pending,
    refractionLevel,
    material,
    tint: clampedTint,
    blur,
    specularOpacity,
    specularSaturation,
    liveBackdrop,
    hasCustomText: false,
    notifyMove: groupCtx?.notifyMove,
    notifyGeometryChange: groupCtx?.notifyGeometryChange,
    gpuWake: () => {},
    markBackdropDirty: () => {},
  });
  live.current = {
    ...live.current,
    pull,
    melt,
    disabled: disabled || pending,
    refractionLevel,
    material,
    tint: clampedTint,
    blur,
    specularOpacity,
    specularSaturation,
    liveBackdrop,
    notifyMove: groupCtx?.notifyMove,
    notifyGeometryChange: groupCtx?.notifyGeometryChange,
  };

  const animRef = useRef<{
    hovered: boolean;
    pressed: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    restRect: DOMRect | null;
    pullGoalX: number;
    pullGoalY: number;
    scale: Spring;
    growX: Spring;
    growY: Spring;
    press: Spring;
    pullX: Spring;
    pullY: Spring;
    finalScaleX: number;
    finalScaleY: number;
    glowX: number;
    glowY: number;
    glowO: number;
    moving: boolean;
    wake: () => void;
  }>({
    hovered: false,
    pressed: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    restRect: null,
    pullGoalX: 0,
    pullGoalY: 0,
    scale: { x: 1, v: 0 },
    growX: { x: 0, v: 0 },
    growY: { x: 0, v: 0 },
    press: { x: 0, v: 0 },
    pullX: { x: 0, v: 0 },
    pullY: { x: 0, v: 0 },
    finalScaleX: 1,
    finalScaleY: 1,
    glowX: 0.5,
    glowY: 0.5,
    glowO: 0,
    moving: false,
    wake: () => {},
  });

  useLayoutEffect(() => {
    if (!hostEl) return;
    const sampleColor = () => {
      if (material !== "tinted") {
        computedColorRef.current = null;
        return;
      }
      const wasClustered = hostEl.getAttribute("data-glass-clustered");
      const wasGpu = hostEl.getAttribute("data-glass-webgpu");
      if (wasClustered) hostEl.removeAttribute("data-glass-clustered");
      if (wasGpu) hostEl.removeAttribute("data-glass-webgpu");
      const bg = getComputedStyle(hostEl).backgroundColor;
      if (wasClustered)
        hostEl.setAttribute("data-glass-clustered", wasClustered);
      if (wasGpu) hostEl.setAttribute("data-glass-webgpu", wasGpu);
      computedColorRef.current =
        bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent" ? bg : null;
    };
    sampleColor();
    const measure = () => {
      const w = Math.max(32, Math.round(hostEl.offsetWidth));
      const h = Math.max(28, Math.round(hostEl.offsetHeight));
      setBox((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
      sampleColor();
      live.current.markBackdropDirty();
      live.current.notifyGeometryChange?.();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(hostEl);
    return () => ro.disconnect();
  }, [hostEl, material]);

  useLayoutEffect(() => {
    if (!hostEl) return;
    if (material !== "tinted") {
      computedColorRef.current = null;
      return;
    }
    if (!clusteredRef.current) {
      const wasGpu = hostEl.getAttribute("data-glass-webgpu");
      if (wasGpu) hostEl.removeAttribute("data-glass-webgpu");
      const bg = getComputedStyle(hostEl).backgroundColor;
      if (wasGpu) hostEl.setAttribute("data-glass-webgpu", wasGpu);
      computedColorRef.current =
        bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent" ? bg : null;
    }
  });

  useLayoutEffect(() => {
    if (!groupCtx || !hostEl) return;
    const setClustered = (clustered: boolean) => {
      if (clusteredRef.current === clustered) return;
      clusteredRef.current = clustered;
      if (clustered) {
        hostEl.setAttribute("data-glass-clustered", "true");
      } else {
        hostEl.removeAttribute("data-glass-clustered");
        live.current.markBackdropDirty();
        live.current.gpuWake();
      }
    };
    const unregister = groupCtx.register({
      id: filterId,
      clusterKey,
      el: hostEl,
      readLive: () => {
        const a = animRef.current;
        return {
          tx: a.pullX.x,
          ty: a.pullY.x,
          vx: a.pullX.v,
          vy: a.pullY.v,
          scaleX: a.finalScaleX,
          scaleY: a.finalScaleY,
          press: a.press.x,
          hover: a.hovered ? 1 : 0,
          glowX: a.glowX,
          glowY: a.glowY,
          glowO: a.glowO,
          moving: a.moving,
          active: a.hovered || a.pressed,
          material: live.current.material,
          tint: live.current.tint,
          color: computedColorRef.current,
          melt: live.current.melt,
        };
      },
      setClustered,
    });
    return () => {
      unregister();
      setClustered(false);
    };
  }, [groupCtx, hostEl, filterId, clusterKey]);

  useEffect(() => {
    scaleRatio.set(refractionLevel);
    animRef.current.wake();
  }, [refractionLevel, scaleRatio]);

  useEffect(() => {
    ensureSwapStyles();
  }, []);

  useEffect(() => {
    if (groupCtx || renderer === "svg" || !isGlassGpuSupported()) {
      setWebgpuReady(false);
      return;
    }
    let alive = true;
    void ensureGlassRuntime().then((rt) => {
      if (alive && rt) setWebgpuReady(true);
    });
    return () => {
      alive = false;
    };
  }, [groupCtx, renderer]);

  useEffect(() => {
    if (!hostEl || !webgpuReady || groupCtx || renderer === "svg") return;
    const canvas = webgpuCanvasRef.current;
    if (!canvas) return;
    const contentNode = contentRef.current;

    let cancelled = false;
    let raf = 0;
    let last = 0;
    let backdropDirty = true;
    let dynamicBackdrop = false;
    let lastSnapAt = 0;
    let surface: AnyGlassSurface | null = null;
    let pressCtrl: PressController | null = null;
    let pointerClientX = 0;
    let pointerClientY = 0;
    let pointerTracked = false;
    let inView = true;
    const lightTracker = createLightTracker();

    const wakeGpu = () => {
      if (!raf && surface && !cancelled && inView) {
        raf = requestAnimationFrame(drawGpu);
      }
    };
    live.current.gpuWake = wakeGpu;
    live.current.markBackdropDirty = () => {
      backdropDirty = true;
      if (inView) wakeGpu();
    };

    const drawGpu = (now: number) => {
      raf = 0;
      if (cancelled || !surface || !pressCtrl || !inView) return;
      if (clusteredRef.current) {
        if (contentRef.current) contentRef.current.style.transform = "";
        return;
      }

      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;

      const w = Math.max(32, hostEl.offsetWidth);
      const h = Math.max(28, hostEl.offsetHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const cw = w + WEBGPU_PAD * 2;
      const ch = h + WEBGPU_PAD * 2;
      const pw = Math.max(1, Math.round(cw * dpr));
      const ph = Math.max(1, Math.round(ch * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
        backdropDirty = true;
      }

      const hostRect = hostEl.getBoundingClientRect();
      if (hostRect.width <= 0 || hostRect.height <= 0) return;

      const wantLive = live.current.liveBackdrop || dynamicBackdrop;
      if (backdropDirty || (wantLive && now - lastSnapAt >= 33)) {
        backdropDirty = false;
        lastSnapAt = now;
        let snap = snapCanvasRef.current;
        if (!snap) {
          snap = document.createElement("canvas");
          snapCanvasRef.current = snap;
        }
        const excludeOriginLeft = hostRect.left - WEBGPU_PAD;
        const excludeOriginTop = hostRect.top - WEBGPU_PAD;
        const snapRes = captureDomSnapshot(snap, {
          left: excludeOriginLeft,
          top: excludeOriginTop,
          width: cw,
          height: ch,
          dpr,
          exclude: [hostEl],
          onStale: () => {
            backdropDirty = true;
            wakeGpu();
          },
        });
        dynamicBackdrop = snapRes.hasDynamic;
        surface.uploadBackdrop(snap, [
          WEBGPU_PAD * dpr,
          WEBGPU_PAD * dpr,
          (WEBGPU_PAD + w) * dpr,
          (WEBGPU_PAD + h) * dpr,
        ]);
      }

      const a = animRef.current;
      const ptrCanvas: [number, number] | null = pointerTracked
        ? [
            pointerClientX - hostRect.left + WEBGPU_PAD,
            pointerClientY - hostRect.top + WEBGPU_PAD,
          ]
        : null;
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const strength = reducedMotion ? 0 : 1;
      const pressOut = pressCtrl.step({
        x: WEBGPU_PAD,
        y: WEBGPU_PAD,
        width: w,
        height: h,
        held: a.pressed,
        hovered: a.hovered,
        pointer: ptrCanvas,
        dt,
        strength,
        pull: live.current.pull,
      });

      const isDark = document.documentElement.classList.contains("dark");
      const cfg = live.current;
      let tintRgba: [number, number, number, number] | null = null;
      if (cfg.material === "tinted") {
        const parsed = parseCssColorRgba(computedColorRef.current);
        if (parsed) {
          tintRgba = [
            parsed[0],
            parsed[1],
            parsed[2],
            Math.min(0.88, parsed[3] * 0.88),
          ];
        } else {
          tintRgba = [0.2, 0.48, 0.96, 0.84];
        }
      } else if (cfg.tint > 0.002) {
        tintRgba = isDark
          ? [0.11, 0.11, 0.13, cfg.tint * 0.78]
          : [1, 1, 1, cfg.tint * 0.78];
      }

      const cssRadius = parseFloat(
        getComputedStyle(hostEl).borderTopLeftRadius
      );
      const shapeRadius: number | "capsule" =
        !Number.isFinite(cssRadius) || cssRadius >= Math.min(w, h) * 0.49
          ? "capsule"
          : cssRadius;

      const hoverGlow = a.hovered && !a.pressed && ptrCanvas ? 0.22 : 0;
      const glowTuple: [number, number, number] | null =
        pressOut.glowAlpha > 0.003 && pressOut.glowX >= 0
          ? [pressOut.glowX, pressOut.glowY, pressOut.glowAlpha]
          : hoverGlow > 0 && ptrCanvas
            ? [ptrCanvas[0], ptrCanvas[1], hoverGlow]
            : null;

      const lightMoving = stepLightTracker(
        lightTracker,
        hostRect.left + hostRect.width * 0.5,
        hostRect.top + hostRect.height * 0.5,
        pointerClientX,
        pointerClientY,
        pointerTracked && !reducedMotion,
        dt
      );

      const res = surface.render(
        pw,
        ph,
        {
          material: cfg.material,
          tintColor: tintRgba,
          dpr,
          blur:
            cfg.material === "clear" && cfg.tint <= 0.002
              ? Math.min(cfg.blur, 0.18)
              : cfg.blur,
          refractionLevel: cfg.refractionLevel,
          specularOpacity: cfg.specularOpacity,
          specularSaturation: cfg.specularSaturation,
          fuse: 0,
          initialDark: isDark,
          adaptive: cfg.material === "clear",
          pressAmount: pressOut.amount,
          pressBend: cfg.pull ? pressOut.bend : 0,
          glow: glowTuple,
          cursorDir: [lightTracker.x, lightTracker.y],
          cursorMix: lightTracker.mix,
          timeSec: now * 0.001,
          dtSec: dt,
        },
        [
          {
            x: pressOut.x,
            y: pressOut.y,
            width: pressOut.width,
            height: pressOut.height,
            radius: shapeRadius,
          },
        ]
      );

      if (contentRef.current) {
        if (groupCtx) {
          contentRef.current.style.transform = "";
        } else {
          const dx = pressOut.x + pressOut.width * 0.5 - (WEBGPU_PAD + w * 0.5);
          const dy =
            pressOut.y + pressOut.height * 0.5 - (WEBGPU_PAD + h * 0.5);
          contentRef.current.style.transform =
            Math.abs(dx) > 0.01 ||
            Math.abs(dy) > 0.01 ||
            Math.abs(pressOut.scale - 1) > 0.0005
              ? `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${pressOut.scale.toFixed(4)})`
              : "";
        }
        if (cfg.material === "clear" && !cfg.hasCustomText) {
          contentRef.current.style.color =
            res.darkness > 0.52 ? "#fafafa" : "#171717";
        } else {
          contentRef.current.style.color = "";
        }
      }

      if (
        pressOut.moving ||
        res.moving ||
        lightMoving ||
        a.pressed ||
        live.current.liveBackdrop ||
        dynamicBackdrop
      ) {
        wakeGpu();
      } else {
        last = 0;
      }
    };

    let wasNearCursor = false;
    const onPointerMoveWin = (e: PointerEvent) => {
      pointerClientX = e.clientX;
      pointerClientY = e.clientY;
      pointerTracked = e.pointerType !== "touch" || animRef.current.pressed;
      if (animRef.current.hovered || animRef.current.pressed) {
        wasNearCursor = true;
        wakeGpu();
        return;
      }
      if (e.pointerType !== "mouse") return;
      const r = hostEl.getBoundingClientRect();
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
        wakeGpu();
      }
    };
    const onPointerLeaveWin = () => {
      if (!pointerTracked) return;
      pointerTracked = false;
      wasNearCursor = false;
      wakeGpu();
    };
    const onTouchEndWin = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || !pointerTracked) return;
      pointerTracked = false;
      wasNearCursor = false;
      wakeGpu();
    };
    const markScrollDirty = () => {
      backdropDirty = true;
      wakeGpu();
    };

    void ensureGlassRuntime().then((rt) => {
      if (cancelled || !rt) return;
      try {
        surface = rt.createSurface(canvas);
        pressCtrl = rt.createPress();
        hostEl.setAttribute("data-glass-webgpu", "true");
        backdropDirty = true;
        wakeGpu();
      } catch {
        surface?.destroy();
        pressCtrl?.destroy();
        surface = null;
        pressCtrl = null;
      }
    });

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView) {
          backdropDirty = true;
          wakeGpu();
        }
      },
      { rootMargin: "160px" }
    );
    io.observe(hostEl);

    const mo = new MutationObserver(() => {
      backdropDirty = true;
      wakeGpu();
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });

    hostEl.addEventListener("pointermove", onPointerMoveWin);
    hostEl.addEventListener("pointerenter", onPointerMoveWin);
    hostEl.addEventListener("pointerdown", onPointerMoveWin);
    window.addEventListener("pointermove", onPointerMoveWin, { passive: true });
    window.addEventListener("pointerup", onTouchEndWin, { passive: true });
    window.addEventListener("pointercancel", onTouchEndWin, { passive: true });
    document.addEventListener("pointerleave", onPointerLeaveWin);
    window.addEventListener("scroll", markScrollDirty, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", markScrollDirty, { passive: true });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      hostEl.removeAttribute("data-glass-webgpu");
      if (contentNode) {
        contentNode.style.transform = "";
        contentNode.style.color = "";
      }
      live.current.gpuWake = () => {};
      live.current.markBackdropDirty = () => {};
      io.disconnect();
      mo.disconnect();
      hostEl.removeEventListener("pointermove", onPointerMoveWin);
      hostEl.removeEventListener("pointerenter", onPointerMoveWin);
      hostEl.removeEventListener("pointerdown", onPointerMoveWin);
      window.removeEventListener("pointermove", onPointerMoveWin);
      window.removeEventListener("pointerup", onTouchEndWin);
      window.removeEventListener("pointercancel", onTouchEndWin);
      document.removeEventListener("pointerleave", onPointerLeaveWin);
      window.removeEventListener("scroll", markScrollDirty, { capture: true });
      window.removeEventListener("resize", markScrollDirty);
      surface?.destroy();
      pressCtrl?.destroy();
    };
  }, [hostEl, webgpuReady, groupCtx, renderer]);

  useEffect(() => {
    live.current.gpuWake();
  });

  useEffect(() => {
    if (!hostEl) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let last = 0;

    const tick = (now: number) => {
      raf = 0;
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;
      const a = animRef.current;
      const w = Math.max(hostEl.offsetWidth, 1);
      const h = Math.max(hostEl.offsetHeight, 1);
      const maxScale = 1 + (2 * MAX_GROW_PX) / w;
      const targetScale = a.pressed
        ? Math.min(PRESS_SCALE, maxScale)
        : a.hovered
          ? Math.min(HOVER_SCALE, maxScale)
          : 1;
      const hov = a.hovered ? 1 : 0;
      const holding = a.pressed && live.current.pull;
      const still = reduced.matches;

      let moving = false;
      if (still) {
        a.scale = { x: targetScale, v: 0 };
        a.growX = { x: hov, v: 0 };
        a.growY = { x: hov, v: 0 };
        a.press = { x: a.pressed ? 1 : 0, v: 0 };
        a.pullX = { x: 0, v: 0 };
        a.pullY = { x: 0, v: 0 };
      } else {
        const s1 = stepSpring(
          a.scale,
          targetScale,
          SPRINGS.press.omega,
          SPRINGS.press.zeta,
          dt
        );
        const s2 = stepSpring(
          a.growX,
          hov,
          SPRINGS.hoverX.omega,
          SPRINGS.hoverX.zeta,
          dt
        );
        const s3 = stepSpring(
          a.growY,
          hov,
          SPRINGS.hoverY.omega,
          SPRINGS.hoverY.zeta,
          dt
        );
        const s4 = stepSpring(
          a.press,
          a.pressed ? 1 : 0,
          SPRINGS.press.omega,
          SPRINGS.press.zeta,
          dt
        );
        const followOmega = (1 / (0.18 + 0.0005 * Math.max(w, h))) * 3.2;
        const p1 = stepSpring(
          a.pullX,
          holding ? a.pullGoalX : 0,
          holding ? followOmega : SPRINGS.pullRelease.omega,
          holding ? 1 : SPRINGS.pullRelease.zeta,
          dt
        );
        const p2 = stepSpring(
          a.pullY,
          holding ? a.pullGoalY : 0,
          holding ? followOmega : SPRINGS.pullRelease.omega,
          holding ? 1 : SPRINGS.pullRelease.zeta,
          dt
        );
        moving = s1 || s2 || s3 || s4 || p1 || p2;
      }

      const longer = Math.max(w, h);
      const maxStretch =
        longer <= PULL.smallUntil ? PULL.smallStretchMax : PULL.stretchMax;
      const sx =
        1 +
        Math.min(
          maxStretch,
          (PULL.stretch * Math.abs(a.pullX.x)) / w +
            PULL.stretchPerSpeed * Math.abs(a.pullX.v)
        );
      const sy =
        1 +
        Math.min(
          maxStretch,
          (PULL.stretch * Math.abs(a.pullY.x)) / h +
            PULL.stretchPerSpeed * Math.abs(a.pullY.v)
        );
      const stretchX = sx / Math.sqrt(sy);
      const stretchY = sy / Math.sqrt(sx);

      // Out-of-phase hoverX / hoverY wobble gives the signature liquid-drop bounce.
      const wobbleDiff = a.growX.x - a.growY.x;
      const wobbleX = 1 + 0.045 * wobbleDiff;
      const wobbleY = 1 - 0.045 * wobbleDiff;

      const finalScaleX = a.scale.x * wobbleX * stretchX;
      const finalScaleY = a.scale.x * wobbleY * stretchY;
      a.finalScaleX = finalScaleX;
      a.finalScaleY = finalScaleY;
      a.moving = moving;

      if (groupCtx || !hostEl.hasAttribute("data-glass-webgpu")) {
        if (Math.abs(a.pullX.x) > 0.01 || Math.abs(a.pullY.x) > 0.01) {
          hostEl.style.translate = `${a.pullX.x.toFixed(2)}px ${a.pullY.x.toFixed(2)}px`;
        } else {
          hostEl.style.translate = "";
        }

        if (
          Math.abs(finalScaleX - 1) > 0.0005 ||
          Math.abs(finalScaleY - 1) > 0.0005
        ) {
          hostEl.style.scale = `${finalScaleX.toFixed(4)} ${finalScaleY.toFixed(4)}`;
        } else {
          hostEl.style.scale = "";
        }
      } else {
        hostEl.style.translate = "";
        hostEl.style.scale = "";
      }

      scaleRatio.set(
        live.current.refractionLevel * (1 + 0.35 * Math.max(0, a.press.x))
      );
      const glowOpacity = 0.18 * hov + 0.28 * Math.max(0, a.press.x);
      a.glowO = glowOpacity;
      hostEl.style.setProperty("--glass-glow-o", glowOpacity.toFixed(3));
      live.current.gpuWake();
      live.current.notifyMove?.();

      if (moving) {
        raf = requestAnimationFrame(tick);
      } else {
        last = 0;
      }
    };

    const anim = animRef.current;
    const wake = () => {
      live.current.notifyMove?.();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    anim.wake = wake;

    return () => {
      cancelAnimationFrame(raf);
      anim.wake = () => {};
      hostEl.style.translate = "";
      hostEl.style.scale = "";
    };
  }, [hostEl, scaleRatio, groupCtx]);

  const updatePointerGlow = useCallback(
    (clientX: number, clientY: number) => {
      if (!hostEl) return;
      const rect = animRef.current.restRect ?? hostEl.getBoundingClientRect();
      const nx = (clientX - rect.left) / Math.max(rect.width, 1);
      const ny = (clientY - rect.top) / Math.max(rect.height, 1);
      animRef.current.glowX = nx;
      animRef.current.glowY = ny;
      hostEl.style.setProperty("--glass-px", `${(nx * 100).toFixed(1)}%`);
      hostEl.style.setProperty("--glass-py", `${(ny * 100).toFixed(1)}%`);
    },
    [hostEl]
  );

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    onPointerEnter?.(e as React.PointerEvent<HTMLButtonElement>);
    if (live.current.disabled) return;
    if (e.pointerType !== "touch") {
      animRef.current.hovered = true;
      updatePointerGlow(e.clientX, e.clientY);
      animRef.current.wake();
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    onPointerLeave?.(e as React.PointerEvent<HTMLButtonElement>);
    const a = animRef.current;
    a.hovered = false;
    if (a.pointerId === -1) {
      a.pressed = false;
    }
    a.wake();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    onPointerDown?.(e as React.PointerEvent<HTMLButtonElement>);
    if (live.current.disabled || e.button !== 0) return;
    const a = animRef.current;
    a.pressed = true;
    a.pointerId = e.pointerId;
    a.startX = e.clientX;
    a.startY = e.clientY;
    a.pullGoalX = 0;
    a.pullGoalY = 0;
    a.restRect = hostEl?.getBoundingClientRect() ?? null;
    updatePointerGlow(e.clientX, e.clientY);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    a.wake();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    onPointerMove?.(e as React.PointerEvent<HTMLButtonElement>);
    const a = animRef.current;
    if (a.hovered) {
      updatePointerGlow(e.clientX, e.clientY);
    }
    if (!a.pressed || e.pointerId !== a.pointerId || !live.current.pull) {
      return;
    }
    const rect = a.restRect;
    if (!rect) return;
    const h = Math.max(rect.height, 1);
    // Pull directly from press origin (`rust-glass` PressEffect parity) so wide pills slide effortlessly
    const rawX = e.clientX - a.startX;
    const rawY = e.clientY - a.startY;
    const limit = Math.min(18, Math.max(8, h * 0.42));

    a.pullGoalX = rubberBand(rawX, limit, PULL.resistance);
    a.pullGoalY = rubberBand(rawY, limit, PULL.resistance);
    a.wake();
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLElement>) => {
    if (e.type === "pointercancel") {
      onPointerCancel?.(e as React.PointerEvent<HTMLButtonElement>);
    } else {
      onPointerUp?.(e as React.PointerEvent<HTMLButtonElement>);
    }
    const a = animRef.current;
    if (a.pointerId !== -1 && e.pointerId !== a.pointerId) return;
    a.pressed = false;
    a.pointerId = -1;
    a.restRect = null;
    a.pullGoalX = 0;
    a.pullGoalY = 0;
    if (e.pointerType === "touch") {
      a.hovered = false;
    }
    live.current.gpuWake();
    a.wake();
  };

  const handleClick = async (e: React.MouseEvent<HTMLElement>) => {
    if (live.current.disabled) {
      e.preventDefault();
      return;
    }
    if (!onClick) return;
    const res = onClick(e);
    if (res && typeof (res as Promise<unknown>).then === "function") {
      setPending(true);
      try {
        await res;
      } finally {
        setPending(false);
      }
    }
  };

  const ownClass = asChild
    ? `${(Children.only(children) as React.ReactElement<{ className?: string }>).props.className ?? ""} ${className}`
    : className;
  live.current.hasCustomText =
    /\btext-(?!center|left|right|xs|sm|base|lg|xl|2xl)/.test(ownClass);
  const hasCustomRadius = /(^|\s)!?rounded-/.test(ownClass);
  const corners = hasCustomRadius ? "" : "rounded-full";
  const radius = Math.floor(Math.min(box.width, box.height) / 2);
  const bezelWidth = Math.max(4, Math.min(18, radius - 2));
  const isClear = material === "clear";

  const baseClasses = cn(
    "relative isolate inline-flex shrink-0 cursor-pointer items-center justify-center font-semibold whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:opacity-40 [&_svg]:shrink-0",
    corners,
    SIZES[size],
    isClear
      ? "text-neutral-900 dark:text-white"
      : "shadow-[0_6px_20px_rgba(0,0,0,0.16),inset_0_1px_0_rgba(255,255,255,0.28)]"
  );

  const glassOverlay = (
    <>
      {webgpuReady && !groupCtx && renderer !== "svg" && (
        <canvas
          ref={webgpuCanvasRef}
          data-glass-webgpu-canvas=""
          className="pointer-events-none absolute -z-10"
          style={{
            left: -WEBGPU_PAD,
            top: -WEBGPU_PAD,
            width: box.width + WEBGPU_PAD * 2,
            height: box.height + WEBGPU_PAD * 2,
          }}
        />
      )}
      {isClear && (
        <>
          <RefractionFilter
            id={filterId}
            width={box.width}
            height={box.height}
            radius={radius}
            bezelWidth={bezelWidth}
            glassThickness={64}
            bezelType="convex_squircle"
            refractiveIndex={1.45}
            blur={blur}
            scaleRatio={scaleRatio}
            specularOpacity={specularOpacity}
            specularSaturation={specularSaturation}
          />
          <span
            aria-hidden="true"
            data-glass-plate=""
            className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-white/[var(--glass-btn-tint)] shadow-[0_6px_22px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.65),inset_0_-1px_0_rgba(0,0,0,0.06)] ring-1 ring-black/10 backdrop-blur-md dark:bg-zinc-900/[var(--glass-btn-tint)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.2),inset_0_-1px_0_rgba(255,255,255,0.05)] dark:ring-white/15"
            style={
              canUrlRefract
                ? {
                    backdropFilter: `url(#${filterId})`,
                    WebkitBackdropFilter: `url(#${filterId})`,
                  }
                : undefined
            }
          />
        </>
      )}
      {/* Cursor-tracked specular glow */}
      <span
        aria-hidden="true"
        data-glass-glow=""
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] transition-opacity duration-150"
        style={{
          opacity: "var(--glass-glow-o, 0)",
          background:
            "radial-gradient(circle 72px at var(--glass-px, 50%) var(--glass-py, 50%), rgba(255,255,255,0.42), transparent 72%)",
        }}
      />
    </>
  );

  const eventHandlers = {
    onPointerEnter: handlePointerEnter,
    onPointerLeave: handlePointerLeave,
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUpOrCancel,
    onPointerCancel: handlePointerUpOrCancel,
    onClick: handleClick,
  };

  if (asChild) {
    const child = Children.only(children) as React.ReactElement<{
      className?: string;
      children?: React.ReactNode;
      style?: React.CSSProperties;
    }>;
    return cloneElement(
      child,
      {
        ...rest,
        ...eventHandlers,
        ref: mergedRef,
        "data-glass-tempo": tempo,
        "data-glass-material": material,
        "aria-busy": pending || undefined,
        className: cn(baseClasses, child.props.className, className),
        style: {
          ...(isClear
            ? ({ "--glass-btn-tint": clampedTint } as React.CSSProperties)
            : null),
          ...child.props.style,
        },
      } as Record<string, unknown>,
      <>
        {glassOverlay}
        <span
          ref={contentRef}
          data-glass-content=""
          className="inline-flex items-center justify-center gap-[inherit] will-change-transform"
        >
          <LiquidGlassSwap>{child.props.children}</LiquidGlassSwap>
        </span>
      </>
    );
  }

  return (
    <button
      ref={mergedRef}
      type={type}
      disabled={disabled || pending}
      data-glass-tempo={tempo}
      data-glass-material={material}
      aria-busy={pending || undefined}
      className={cn(baseClasses, className)}
      style={
        isClear
          ? ({ "--glass-btn-tint": clampedTint } as React.CSSProperties)
          : undefined
      }
      {...rest}
      {...eventHandlers}
    >
      {glassOverlay}
      <span
        ref={contentRef}
        data-glass-content=""
        className="inline-flex items-center justify-center gap-[inherit] will-change-transform"
      >
        {icon && iconPosition === "start" && (
          <LiquidGlassSwap>{icon}</LiquidGlassSwap>
        )}
        <LiquidGlassSwap>{children}</LiquidGlassSwap>
        {icon && iconPosition === "end" && (
          <LiquidGlassSwap>{icon}</LiquidGlassSwap>
        )}
      </span>
    </button>
  );
}

export { LiquidGlassButton as GlassButton };
export default LiquidGlassButton;
