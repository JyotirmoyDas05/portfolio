"use client";

import { cn } from "cn";
import { Check, ChevronsUpDown } from "lucide-react";
import type * as React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { captureDomSnapshot } from "@/registry/liquid-glass-webgpu/webgpu-dom-snapshot";
import {
  type AnyGlassSurface,
  ensureGlassRuntime,
  isGlassGpuSupported,
} from "@/registry/liquid-glass-webgpu/webgpu-engine";
import { LiquidGlassLens } from "@/registry/liquid-glass-webgpu/webgpu-lens";
import {
  clamp,
  computeMenuMorphRect,
  createLightTracker,
  createSpring,
  type GlassMaterialPreset,
  lerpMaterial,
  MATERIAL_CLEAR,
  MATERIAL_REGULAR,
  MATERIAL_THICK,
  MENU_MORPH,
  PressController,
  type RgbaTuple,
  smoothstep,
  type SpringState,
  stepLightTracker,
  stepSpringState,
  tintedMaterial,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

export type LiquidGlassMenuSide = "bottom" | "top" | "left" | "right";
export type LiquidGlassMenuAlign = "start" | "center" | "end";

type RectBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type MenuContextValue = {
  open: boolean;
  setOpen: (next: boolean) => void;
  menuId: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  triggerLabelRef: React.RefObject<HTMLSpanElement | null>;
  pressOriginRef: React.RefObject<{ x: number; y: number } | null>;
  openedOnDownRef: React.RefObject<boolean>;
  portalOwnsGlass: boolean;
  setPortalOwnsGlass: (owned: boolean) => void;
  contentOpacityRef: React.RefObject<number>;
};

const MenuContext = createContext<MenuContextValue | null>(null);

function useMenuContext() {
  const ctx = useContext(MenuContext);
  if (!ctx) {
    throw new Error(
      "LiquidGlassMenu components must be used inside LiquidGlassMenu"
    );
  }
  return ctx;
}

export interface LiquidGlassMenuProps {
  children?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function LiquidGlassMenu({
  children,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
}: LiquidGlassMenuProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [portalOwnsGlass, setPortalOwnsGlass] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const triggerLabelRef = useRef<HTMLSpanElement | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const openedOnDownRef = useRef(false);
  const contentOpacityRef = useRef(0);

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const value = useMemo<MenuContextValue>(
    () => ({
      open,
      setOpen,
      menuId,
      triggerRef,
      triggerLabelRef,
      pressOriginRef,
      openedOnDownRef,
      portalOwnsGlass,
      setPortalOwnsGlass,
      contentOpacityRef,
    }),
    [open, setOpen, menuId, portalOwnsGlass]
  );

  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}

export interface LiquidGlassMenuTriggerProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  children?: React.ReactNode;
  /** Leading icon rendered before the label. */
  icon?: React.ReactNode;
  /** Shows a trailing up/down chevron (used by combobox). */
  chevron?: boolean;
  /** Minimum width in px. When set, label aligns to the left. */
  minWidth?: number;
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
}

export function LiquidGlassMenuTrigger({
  children,
  icon,
  chevron = false,
  minWidth,
  material = "clear",
  blur = 0.35,
  refractionLevel = 1,
  specularOpacity = 0.55,
  specularSaturation = 6,
  className,
  style,
  disabled = false,
  role,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerEnter,
  onPointerLeave,
  onClick,
  onKeyDown,
  ...rest
}: LiquidGlassMenuTriggerProps) {
  const {
    open,
    setOpen,
    menuId,
    triggerRef,
    triggerLabelRef,
    pressOriginRef,
    openedOnDownRef,
    portalOwnsGlass,
  } = useMenuContext();

  const [gpuReady, setGpuReady] = useState(false);
  const pressRef = useRef<PressController | null>(null);
  const pressStateRef = useRef({
    held: false,
    hovered: false,
    px: 0,
    py: 0,
    restLeft: 0,
    restTop: 0,
    restW: 0,
    restH: 0,
  });

  // Drive subtle rust-glass PressEffect swell/pull on the resting trigger.
  useEffect(() => {
    const btn = triggerRef.current;
    if (disabled || open) {
      pressStateRef.current.held = false;
      if (btn) btn.style.transform = "";
      return;
    }
    if (!pressRef.current) pressRef.current = new PressController();
    const ctrl = pressRef.current;
    let raf = 0;
    let last = 0;
    let cancelled = false;

    const tick = (now: number) => {
      raf = 0;
      if (cancelled) return;
      const el = triggerRef.current;
      if (!el) return;

      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;
      const st = pressStateRef.current;
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const restW = Math.max(st.restW || el.offsetWidth, 36);
      const restH = Math.max(st.restH || el.offsetHeight, 36);
      const frame = ctrl.step({
        x: st.restLeft,
        y: st.restTop,
        width: restW,
        height: restH,
        held: st.held,
        hovered: st.hovered,
        pointer: [st.px, st.py],
        strength: reduced ? 0 : 1,
        dt,
      });

      const dx = frame.x + frame.width * 0.5 - (st.restLeft + restW * 0.5);
      const dy = frame.y + frame.height * 0.5 - (st.restTop + restH * 0.5);
      const sx = frame.width / Math.max(restW, 1);
      const sy = frame.height / Math.max(restH, 1);
      if (frame.moving || st.held) {
        el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      } else {
        el.style.transform = "";
      }

      if (frame.moving) {
        raf = requestAnimationFrame(tick);
      } else {
        last = 0;
      }
    };

    const wake = () => {
      if (!raf && !cancelled) raf = requestAnimationFrame(tick);
    };

    const releaseHeld = () => {
      if (!pressStateRef.current.held) return;
      pressStateRef.current.held = false;
      wake();
    };

    if (!btn) return;
    btn.addEventListener("pointerdown", wake);
    btn.addEventListener("pointermove", wake);
    btn.addEventListener("pointerup", releaseHeld);
    btn.addEventListener("pointercancel", releaseHeld);
    window.addEventListener("pointerup", releaseHeld, true);
    window.addEventListener("pointercancel", releaseHeld, true);
    window.addEventListener("blur", releaseHeld);
    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      btn.style.transform = "";
      btn.removeEventListener("pointerdown", wake);
      btn.removeEventListener("pointermove", wake);
      btn.removeEventListener("pointerup", releaseHeld);
      btn.removeEventListener("pointercancel", releaseHeld);
      window.removeEventListener("pointerup", releaseHeld, true);
      window.removeEventListener("pointercancel", releaseHeld, true);
      window.removeEventListener("blur", releaseHeld);
    };
  }, [disabled, open, triggerRef]);

  const hasText =
    children !== undefined && children !== null && children !== "";

  return (
    <button
      ref={triggerRef}
      type="button"
      role={role ?? (chevron ? "combobox" : undefined)}
      aria-haspopup={chevron ? "listbox" : "menu"}
      aria-expanded={open}
      aria-controls={open ? menuId : undefined}
      disabled={disabled}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (disabled || e.button !== 0) return;
        const rect = e.currentTarget.getBoundingClientRect();
        pressStateRef.current.restLeft = rect.left;
        pressStateRef.current.restTop = rect.top;
        pressStateRef.current.restW = e.currentTarget.offsetWidth;
        pressStateRef.current.restH = e.currentTarget.offsetHeight;
        pressStateRef.current.px = e.clientX;
        pressStateRef.current.py = e.clientY;
        pressOriginRef.current = { x: e.clientX, y: e.clientY };

        // Press opens immediately so press-slide-release works like rust-glass.
        if (!open) {
          pressStateRef.current.held = false;
          openedOnDownRef.current = true;
          setOpen(true);
        } else {
          pressStateRef.current.held = false;
          openedOnDownRef.current = false;
        }
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        pressStateRef.current.px = e.clientX;
        pressStateRef.current.py = e.clientY;
      }}
      onPointerUp={(e) => {
        onPointerUp?.(e);
        pressStateRef.current.held = false;
      }}
      onPointerCancel={(e) => {
        onPointerCancel?.(e);
        pressStateRef.current.held = false;
      }}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        if (e.pointerType === "mouse") {
          pressStateRef.current.hovered = true;
        }
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        pressStateRef.current.hovered = false;
      }}
      onClick={(e) => {
        onClick?.(e);
        if (disabled) return;
        if (openedOnDownRef.current) {
          openedOnDownRef.current = false;
          return;
        }
        setOpen(!open);
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (disabled) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!open) setOpen(true);
        }
      }}
      className={cn(
        "relative inline-flex h-10 cursor-pointer items-center rounded-full text-[15px] font-semibold tracking-[-0.01em] text-neutral-900 select-none outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF] disabled:cursor-not-allowed disabled:opacity-45 dark:text-white",
        hasText
          ? minWidth
            ? "justify-between gap-2 px-4"
            : "justify-center gap-2 px-4"
          : "w-10 justify-center px-0",
        className
      )}
      style={{
        minWidth: minWidth ? `${minWidth}px` : undefined,
        maxWidth: "100%",
        ...style,
      }}
      {...rest}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{
          opacity: portalOwnsGlass ? 0 : 1,
        }}
      >
        <LiquidGlassLens
          hostRef={triggerRef}
          material={material}
          tint={material === "tinted" ? 0.24 : 0}
          radius="capsule"
          blur={blur}
          refractionLevel={refractionLevel}
          specularOpacity={specularOpacity}
          specularSaturation={specularSaturation}
          pad={18}
          onReadyChange={setGpuReady}
        />

        {!gpuReady && (
          <span className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-white/75 shadow-[0_6px_20px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.85)] ring-1 ring-black/10 backdrop-blur-xl dark:bg-zinc-900/75 dark:shadow-[0_8px_24px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.2)] dark:ring-white/15" />
        )}
      </span>

      <span
        ref={triggerLabelRef}
        className={cn(
          "relative z-10 inline-flex items-center gap-2",
          minWidth && hasText ? "w-full justify-between" : "justify-center"
        )}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          {icon ? (
            <span className="inline-flex shrink-0 items-center [&_svg]:size-[17px]">
              {icon}
            </span>
          ) : null}
          {hasText ? <span className="truncate">{children}</span> : null}
        </span>
        {chevron ? (
          <ChevronsUpDown
            aria-hidden="true"
            className="size-4 shrink-0 opacity-60"
          />
        ) : null}
      </span>
    </button>
  );
}

function placeMenuRect(
  anchor: RectBox,
  size: { width: number; height: number },
  side: LiquidGlassMenuSide,
  align: LiquidGlassMenuAlign,
  sideOffset: number
): RectBox {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const margin = 8;

  let resolvedSide = side;
  if (
    side === "bottom" &&
    anchor.top + sideOffset + size.height > vh - margin &&
    anchor.top + anchor.height - sideOffset - size.height >= margin
  ) {
    resolvedSide = "top";
  } else if (
    side === "top" &&
    anchor.top + anchor.height - sideOffset - size.height < margin &&
    anchor.top + sideOffset + size.height <= vh - margin
  ) {
    resolvedSide = "bottom";
  } else if (
    side === "right" &&
    anchor.left + sideOffset + size.width > vw - margin &&
    anchor.left + anchor.width - sideOffset - size.width >= margin
  ) {
    resolvedSide = "left";
  } else if (
    side === "left" &&
    anchor.left + anchor.width - sideOffset - size.width < margin &&
    anchor.left + sideOffset + size.width <= vw - margin
  ) {
    resolvedSide = "right";
  }

  let left = anchor.left;
  let top = anchor.top + sideOffset;

  if (resolvedSide === "bottom" || resolvedSide === "top") {
    top =
      resolvedSide === "bottom"
        ? anchor.top + sideOffset
        : anchor.top + anchor.height - sideOffset - size.height;
    if (align === "start") {
      left = anchor.left;
    } else if (align === "end") {
      left = anchor.left + anchor.width - size.width;
    } else {
      left = anchor.left + (anchor.width - size.width) * 0.5;
    }
  } else {
    left =
      resolvedSide === "right"
        ? anchor.left + sideOffset
        : anchor.left + anchor.width - sideOffset - size.width;
    if (align === "start") {
      top = anchor.top;
    } else if (align === "end") {
      top = anchor.top + anchor.height - size.height;
    } else {
      top = anchor.top + (anchor.height - size.height) * 0.5;
    }
  }

  left = clamp(left, margin, Math.max(margin, vw - size.width - margin));
  top = clamp(top, margin, Math.max(margin, vh - size.height - margin));

  return { left, top, width: size.width, height: size.height };
}

function readTriggerBox(trigger: HTMLElement | null): RectBox {
  if (!trigger) return { left: 100, top: 100, width: 120, height: 40 };
  const r = trigger.getBoundingClientRect();
  return {
    left: r.left,
    top: r.top,
    width: Math.max(r.width, 36),
    height: Math.max(r.height, 36),
  };
}

const PORTAL_PAD = 44;

export interface LiquidGlassMenuContentProps
  extends React.HTMLAttributes<HTMLDivElement> {
  /** Which side of the trigger the menu opens on. @default "bottom" */
  side?: LiquidGlassMenuSide;
  /** Alignment along the chosen side. @default "start" */
  align?: LiquidGlassMenuAlign;
  /** Offset from the anchor edge in px (0 morphs in-place over the trigger). @default 0 */
  sideOffset?: number;
  /** Menu width in px. @default 220 */
  width?: number;
  /** Corner radius in px (matches rust-glass 22px). @default 22 */
  radius?: number;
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
  /** Base material for the menu glass. @default "clear" */
  material?: "clear" | "tinted";
}

export function LiquidGlassMenuContent({
  children,
  side = "bottom",
  align = "start",
  sideOffset = 0,
  width = 220,
  radius = 22,
  blur = 0.35,
  refractionLevel = 1,
  specularOpacity = 0.55,
  specularSaturation = 6,
  tint = 0,
  material = "clear",
  className,
  role,
  ...rest
}: LiquidGlassMenuContentProps) {
  const {
    open,
    setOpen,
    menuId,
    triggerRef,
    triggerLabelRef,
    pressOriginRef,
    setPortalOwnsGlass,
    contentOpacityRef,
  } = useMenuContext();

  const [prevOpen, setPrevOpen] = useState(open);
  const [present, setPresent] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open && !present) setPresent(true);
  }

  const portalRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const fallbackRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapRef = useRef<HTMLCanvasElement | null>(null);
  const wasPresentRef = useRef(false);
  const labelAnimRef = useRef<Animation | null>(null);

  const springsRef = useRef<{
    pace: SpringState;
    edgeA: SpringState;
    sizeA: SpringState;
    edgeX: SpringState;
    sizeX: SpringState;
  } | null>(null);

  const [menuRect, setMenuRect] = useState<RectBox>({
    left: 0,
    top: 0,
    width,
    height: 120,
  });

  const cfgRef = useRef({
    open,
    side,
    align,
    sideOffset,
    width,
    radius,
    blur,
    refractionLevel,
    specularOpacity,
    specularSaturation,
    tint: clamp(tint, 0, 1),
    material,
    wake: () => {},
    markDirty: () => {},
  });

  useEffect(() => {
    const cfg = cfgRef.current;
    cfg.open = open;
    cfg.side = side;
    cfg.align = align;
    cfg.sideOffset = sideOffset;
    cfg.width = width;
    cfg.radius = radius;
    cfg.blur = blur;
    cfg.refractionLevel = refractionLevel;
    cfg.specularOpacity = specularOpacity;
    cfg.specularSaturation = specularSaturation;
    cfg.tint = clamp(tint, 0, 1);
    cfg.material = material;
    cfg.wake();
  });

  // Measure menu content height and place relative to trigger.
  useLayoutEffect(() => {
    if (!present) return;
    const panel = panelRef.current;
    const measure = () => {
      const anchor = readTriggerBox(triggerRef.current);
      const maxVw = Math.max(140, window.innerWidth - 16);
      const resolvedW = Math.min(Math.max(width, anchor.width), maxVw);
      const measuredH = panel
        ? Math.min(
            Math.max(48, Math.round(panel.offsetHeight)),
            Math.max(120, window.innerHeight - 16)
          )
        : 120;
      const next = placeMenuRect(
        anchor,
        { width: resolvedW, height: measuredH },
        side,
        align,
        sideOffset
      );
      setMenuRect((prev) =>
        Math.abs(prev.left - next.left) < 0.5 &&
        Math.abs(prev.top - next.top) < 0.5 &&
        Math.abs(prev.width - next.width) < 0.5 &&
        Math.abs(prev.height - next.height) < 0.5
          ? prev
          : next
      );
      cfgRef.current.markDirty();
    };
    measure();
    if (!panel) return;
    const ro = new ResizeObserver(measure);
    ro.observe(panel);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [present, side, align, sideOffset, width, triggerRef]);

  // Dismiss on outside press, Escape, or keyboard navigation.
  useEffect(() => {
    if (!open) return;

    const onPointerDownDoc = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setOpen(false);
    };

    const onPointerUpDoc = (e: PointerEvent) => {
      // rust-glass press-slide-release: if user pressed trigger, slid > 12px onto an item, and released, pick it.
      const origin = pressOriginRef.current;
      pressOriginRef.current = null;
      if (!origin || contentOpacityRef.current <= 0.45) return;
      const dist = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
      if (dist <= 12) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const item = el?.closest<HTMLElement>(
        '[data-glass-menu-item="true"]:not([aria-disabled="true"])'
      );
      if (item && panelRef.current?.contains(item)) {
        item.click();
      }
    };

    const onKeyDownDoc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }

      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "Home" ||
        e.key === "End"
      ) {
        const panel = panelRef.current;
        if (!panel) return;
        const items = Array.from(
          panel.querySelectorAll<HTMLElement>(
            '[data-glass-menu-item="true"]:not([aria-disabled="true"])'
          )
        );
        if (items.length === 0) return;
        e.preventDefault();
        const activeIdx = items.indexOf(document.activeElement as HTMLElement);
        let nextIdx = 0;
        if (e.key === "Home") {
          nextIdx = 0;
        } else if (e.key === "End") {
          nextIdx = items.length - 1;
        } else if (e.key === "ArrowDown") {
          nextIdx = activeIdx < 0 ? 0 : (activeIdx + 1) % items.length;
        } else {
          nextIdx =
            activeIdx < 0
              ? items.length - 1
              : (activeIdx - 1 + items.length) % items.length;
        }
        items[nextIdx]?.focus();
      }
    };

    window.addEventListener("pointerdown", onPointerDownDoc, true);
    window.addEventListener("pointerup", onPointerUpDoc, true);
    window.addEventListener("keydown", onKeyDownDoc);
    return () => {
      window.removeEventListener("pointerdown", onPointerDownDoc, true);
      window.removeEventListener("pointerup", onPointerUpDoc, true);
      window.removeEventListener("keydown", onKeyDownDoc);
    };
  }, [open, setOpen, triggerRef, pressOriginRef, contentOpacityRef]);

  // Apple-style blur-in reveal on the trigger label right as the menu finishes retracting.
  useLayoutEffect(() => {
    const labelEl = triggerLabelRef.current;
    if (present) {
      wasPresentRef.current = true;
      labelAnimRef.current?.cancel();
      labelAnimRef.current = null;
      if (labelEl) {
        labelEl.style.opacity = "0";
      }
      return;
    }

    if (!wasPresentRef.current || !labelEl) return;
    wasPresentRef.current = false;
    labelEl.style.opacity = "";
    labelEl.style.filter = "";
    labelEl.style.transform = "";

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    labelAnimRef.current?.cancel();
    labelAnimRef.current = labelEl.animate(
      reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, filter: "blur(8px)", transform: "scale(0.9)" },
            { opacity: 1, filter: "blur(0px)", transform: "scale(1)" },
          ],
      {
        duration: reduced ? 120 : 240,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }
    );
  }, [present, triggerLabelRef]);

  // Main spring + WebGPU/WebGL2 morph rendering loop.
  useEffect(() => {
    if (!present) {
      springsRef.current = null;
      setPortalOwnsGlass(false);
      contentOpacityRef.current = 0;
      return;
    }

    const cfg = cfgRef.current;
    if (!springsRef.current) {
      springsRef.current = {
        pace: createSpring(0),
        edgeA: createSpring(0),
        sizeA: createSpring(0),
        edgeX: createSpring(0),
        sizeX: createSpring(0),
      };
    }
    const sp = springsRef.current;

    let cancelled = false;
    let raf = 0;
    let last = 0;
    let backdropDirty = true;
    let surface: AnyGlassSurface | null = null;
    let surfaceReady = false;
    let cursorX = 0;
    let cursorY = 0;
    let cursorActive = false;
    let wasNearCursor = false;
    let prevCanvasKey = "";
    const lightTracker = createLightTracker();

    const wake = () => {
      if (!raf && !cancelled) raf = requestAnimationFrame(draw);
    };
    const markDirty = () => {
      backdropDirty = true;
      wake();
    };
    cfg.wake = wake;
    cfg.markDirty = markDirty;

    setPortalOwnsGlass(true);

    const draw = (now: number) => {
      raf = 0;
      if (cancelled) return;

      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;

      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const isOpen = cfg.open;
      const goal = isOpen ? 1 : 0;

      let moving = false;
      if (reduced) {
        const step = (s: SpringState) =>
          stepSpringState(s, goal, 0.12, 1, dt, 0.002);
        moving =
          step(sp.pace) ||
          step(sp.edgeA) ||
          step(sp.sizeA) ||
          step(sp.edgeX) ||
          step(sp.sizeX);
      } else if (isOpen) {
        const m0 = stepSpringState(
          sp.pace,
          1,
          MENU_MORPH.openPace.response,
          MENU_MORPH.openPace.damping,
          dt,
          0.002
        );
        const m1 = stepSpringState(
          sp.edgeA,
          1,
          MENU_MORPH.reach.response,
          MENU_MORPH.reach.damping,
          dt,
          0.002
        );
        const m2 = stepSpringState(
          sp.sizeA,
          1,
          MENU_MORPH.size.response,
          MENU_MORPH.size.damping,
          dt,
          0.002
        );
        const m3 = stepSpringState(
          sp.edgeX,
          1,
          MENU_MORPH.reachAcross.response,
          MENU_MORPH.reachAcross.damping,
          dt,
          0.002
        );
        const m4 = stepSpringState(
          sp.sizeX,
          1,
          MENU_MORPH.sizeAcross.response,
          MENU_MORPH.sizeAcross.damping,
          dt,
          0.002
        );
        moving = m0 || m1 || m2 || m3 || m4;
      } else {
        const m0 = stepSpringState(
          sp.pace,
          0,
          MENU_MORPH.closePace.response,
          MENU_MORPH.closePace.damping,
          dt,
          0.002
        );
        const closeR = MENU_MORPH.closeShape.response;
        const closeD = MENU_MORPH.closeShape.damping;
        const m1 = stepSpringState(sp.edgeA, 0, closeR, closeD, dt, 0.002);
        const m2 = stepSpringState(sp.sizeA, 0, closeR, closeD, dt, 0.002);
        const m3 = stepSpringState(sp.edgeX, 0, closeR, closeD, dt, 0.002);
        const m4 = stepSpringState(sp.sizeX, 0, closeR, closeD, dt, 0.002);
        moving = m0 || m1 || m2 || m3 || m4;
      }

      const k = clamp(sp.pace.value, 0, 1);
      if (
        !isOpen &&
        k <= 0.01 &&
        Math.abs(sp.edgeA.value) <= 0.02 &&
        Math.abs(sp.sizeA.value) <= 0.02
      ) {
        setPortalOwnsGlass(false);
        setPresent(false);
        return;
      }

      const anchor = readTriggerBox(triggerRef.current);
      const panel = panelRef.current;
      const maxVw = Math.max(140, window.innerWidth - 16);
      const targetH = panel
        ? Math.min(
            Math.max(48, Math.round(panel.offsetHeight)),
            Math.max(120, window.innerHeight - 16)
          )
        : 120;
      const targetW = Math.min(Math.max(cfg.width, anchor.width), maxVw);
      const target = placeMenuRect(
        anchor,
        { width: targetW, height: targetH },
        cfg.side,
        cfg.align,
        cfg.sideOffset
      );

      const morph = reduced
        ? {
            cx: target.left + target.width * 0.5,
            cy: target.top + target.height * 0.5,
            width: target.width,
            height: target.height,
            radius: cfg.radius,
            alongY: true,
            dir: 1,
          }
        : computeMenuMorphRect(
            anchor,
            target,
            {
              pace: k,
              edgeA: sp.edgeA.value,
              sizeA: sp.sizeA.value,
              edgeX: sp.edgeX.value,
              sizeX: sp.sizeX.value,
            },
            cfg.radius
          );

      // Reveal menu items with rust-glass forming blur + subtle clip & ride.
      const show = isOpen
        ? smoothstep(0.26, 0.84, k)
        : smoothstep(0.24, 0.72, k);
      contentOpacityRef.current = show;

      if (listRef.current) {
        const list = listRef.current;
        const formingBlur = reduced
          ? 0
          : MENU_MORPH.formingBlur * (1 - smoothstep(0.28, 0.94, k));
        const zoomP = clamp(
          (k - MENU_MORPH.contentZoomFrom) /
            Math.max(1 - MENU_MORPH.contentZoomFrom, 0.01),
          0,
          1
        );
        const zoom =
          reduced || !isOpen
            ? 1
            : 1 + MENU_MORPH.contentZoom * (1 - zoomP) ** 1.5;

        const rideX = reduced
          ? 0
          : (morph.cx - (target.left + target.width * 0.5)) * 0.45;
        const rideY = reduced
          ? 0
          : (morph.cy - (target.top + target.height * 0.5)) * 0.45;

        list.style.opacity = show.toFixed(4);
        list.style.filter =
          formingBlur > 0.25 ? `blur(${formingBlur.toFixed(2)}px)` : "";
        list.style.transform =
          Math.abs(rideX) > 0.2 ||
          Math.abs(rideY) > 0.2 ||
          Math.abs(zoom - 1) > 0.001
            ? `translate3d(${rideX.toFixed(2)}px, ${rideY.toFixed(2)}px, 0) scale(${zoom.toFixed(4)})`
            : "";

        if (!reduced && (moving || k < 0.995)) {
          const mLeft = morph.cx - morph.width * 0.5;
          const mTop = morph.cy - morph.height * 0.5;
          const mRight = morph.cx + morph.width * 0.5;
          const mBottom = morph.cy + morph.height * 0.5;
          const cTop = Math.max(0, mTop - target.top);
          const cRight = Math.max(0, target.left + target.width - mRight);
          const cBottom = Math.max(0, target.top + target.height - mBottom);
          const cLeft = Math.max(0, mLeft - target.left);
          list.style.clipPath = `inset(${cTop.toFixed(1)}px ${cRight.toFixed(1)}px ${cBottom.toFixed(1)}px ${cLeft.toFixed(1)}px round ${morph.radius.toFixed(1)}px)`;
        } else {
          list.style.clipPath = "";
        }
      }

      if (fallbackRef.current) {
        const fb = fallbackRef.current;
        if (surfaceReady) {
          fb.style.display = "none";
        } else {
          fb.style.display = "block";
          fb.style.left = `${(morph.cx - morph.width * 0.5).toFixed(2)}px`;
          fb.style.top = `${(morph.cy - morph.height * 0.5).toFixed(2)}px`;
          fb.style.width = `${morph.width.toFixed(2)}px`;
          fb.style.height = `${morph.height.toFixed(2)}px`;
          fb.style.borderRadius = `${morph.radius.toFixed(2)}px`;
          fb.style.opacity = (reduced ? k : 1).toFixed(4);
        }
      }

      let lightMoving = false;
      let adaptMoving = false;
      const canvas = canvasRef.current;

      if (surfaceReady && surface && canvas) {
        const minL = Math.min(anchor.left, target.left) - PORTAL_PAD;
        const minT = Math.min(anchor.top, target.top) - PORTAL_PAD;
        const maxR =
          Math.max(anchor.left + anchor.width, target.left + target.width) +
          PORTAL_PAD;
        const maxB =
          Math.max(anchor.top + anchor.height, target.top + target.height) +
          PORTAL_PAD;
        const cw = Math.max(80, Math.ceil(maxR - minL));
        const ch = Math.max(80, Math.ceil(maxB - minT));
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const pw = Math.max(1, Math.round(cw * dpr));
        const ph = Math.max(1, Math.round(ch * dpr));

        canvas.style.left = `${minL}px`;
        canvas.style.top = `${minT}px`;
        canvas.style.width = `${cw}px`;
        canvas.style.height = `${ch}px`;
        let resized = false;
        if (canvas.width !== pw || canvas.height !== ph) {
          canvas.width = pw;
          canvas.height = ph;
          resized = true;
        }

        const canvasKey = `${Math.round(minL)},${Math.round(minT)},${cw},${ch}`;
        if (canvasKey !== prevCanvasKey) {
          prevCanvasKey = canvasKey;
          backdropDirty = true;
        }

        const shapeLeft = morph.cx - morph.width * 0.5 - minL;
        const shapeTop = morph.cy - morph.height * 0.5 - minT;

        if (resized || backdropDirty) {
          backdropDirty = false;
          let snap = snapRef.current;
          if (!snap) {
            snap = document.createElement("canvas");
            snapRef.current = snap;
          }
          const excludes: Element[] = [canvas];
          if (portalRef.current) excludes.push(portalRef.current);
          if (triggerRef.current) excludes.push(triggerRef.current);
          captureDomSnapshot(snap, {
            left: minL,
            top: minT,
            width: cw,
            height: ch,
            dpr,
            exclude: excludes,
            onStale: markDirty,
          });
          surface.uploadBackdrop(snap, [
            shapeLeft * dpr,
            shapeTop * dpr,
            (shapeLeft + morph.width) * dpr,
            (shapeTop + morph.height) * dpr,
          ]);
        }

        const nearCursor =
          cursorActive &&
          cursorX >= morph.cx - morph.width * 0.5 - 240 &&
          cursorX <= morph.cx + morph.width * 0.5 + 240 &&
          cursorY >= morph.cy - morph.height * 0.5 - 240 &&
          cursorY <= morph.cy + morph.height * 0.5 + 240;

        lightMoving = stepLightTracker(
          lightTracker,
          morph.cx,
          morph.cy,
          cursorX,
          cursorY,
          nearCursor && !reduced,
          dt
        );

        const isDark = document.documentElement.classList.contains("dark");
        // Exact 1:1 rust-glass clear menu optics (no milky wash or blown-out innerGlow).
        const clearMenuMat: GlassMaterialPreset = {
          ...MATERIAL_CLEAR,
          refraction: 28,
          depth: 22,
          outerRefraction: 4,
          outerDepth: 5,
          dispersion: 0.16,
          blur: 1.8,
          lightRange: [0.22, 1],
          darkRange: [0.06, 0.72],
          saturation: 1.35,
          rim: 0.85,
          rimWidth: 0.85,
          rimBase: 0.24,
          darkEdge: 0.22,
          lightSpill: 0.18,
          innerGlow: 0.1,
          innerShadow: 0.06,
          shadow: 0.24,
          shadowRadius: 32,
          shadowY: 13,
        };
        const baseStart =
          cfg.material === "clear" ? MATERIAL_CLEAR : MATERIAL_REGULAR;
        const baseEnd =
          cfg.material === "clear" ? clearMenuMat : MATERIAL_THICK;
        const baseMat = lerpMaterial(baseStart, baseEnd, k);
        const tintRgba: RgbaTuple | null =
          cfg.tint > 0.005
            ? isDark
              ? [0.11, 0.11, 0.13, cfg.tint * 0.65]
              : [1, 1, 1, cfg.tint * 0.72]
            : null;
        const preset: GlassMaterialPreset = tintRgba
          ? tintedMaterial(baseMat, tintRgba)
          : baseMat;

        const res = surface.render(
          pw,
          ph,
          {
            material: cfg.material,
            preset,
            dpr,
            blur: cfg.blur,
            refractionLevel: cfg.refractionLevel,
            specularOpacity: cfg.specularOpacity,
            specularSaturation: cfg.specularSaturation,
            fuse: 0,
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
              x: shapeLeft,
              y: shapeTop,
              width: morph.width,
              height: morph.height,
              radius: morph.radius,
            },
          ]
        );
        adaptMoving = res.moving;
      }

      if (moving || lightMoving || adaptMoving) {
        raf = requestAnimationFrame(draw);
      } else {
        last = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      cursorX = e.clientX;
      cursorY = e.clientY;
      cursorActive = true;
      const panel = panelRef.current;
      if (!panel) return;
      const r = panel.getBoundingClientRect();
      const near =
        e.clientX >= r.left - 240 &&
        e.clientX <= r.right + 240 &&
        e.clientY >= r.top - 240 &&
        e.clientY <= r.bottom + 240;
      if (near || wasNearCursor) {
        wasNearCursor = near;
        wake();
      }
    };

    const onPointerLeave = () => {
      cursorActive = false;
      if (wasNearCursor) {
        wasNearCursor = false;
        wake();
      }
    };

    const onThemeChange = () => markDirty();
    const mo = new MutationObserver(onThemeChange);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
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
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", markDirty, true);
      window.removeEventListener("resize", markDirty);
      surface?.destroy();
      surface = null;
    };
  }, [present, triggerRef, setPortalOwnsGlass, contentOpacityRef]);

  if (!present || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={portalRef}
      data-liquid-glass-menu-portal=""
      className="fixed inset-0 z-50"
      style={{ pointerEvents: "none" }}
    >
      <canvas ref={canvasRef} className="pointer-events-none fixed" />

      <div
        ref={fallbackRef}
        aria-hidden="true"
        className="pointer-events-none fixed hidden bg-white/82 shadow-[0_18px_46px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.8)] ring-1 ring-black/10 backdrop-blur-xl dark:bg-zinc-900/82 dark:shadow-[0_22px_54px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.2)] dark:ring-white/15"
      />

      <div
        ref={panelRef}
        id={menuId}
        role={role ?? "menu"}
        style={{
          position: "fixed",
          left: `${menuRect.left}px`,
          top: `${menuRect.top}px`,
          width: `${menuRect.width}px`,
          pointerEvents: open ? "auto" : "none",
        }}
        className={cn(
          "outline-none select-none text-neutral-900 dark:text-white",
          className
        )}
        {...rest}
      >
        <div
          ref={listRef}
          className="flex max-h-[calc(100dvh-16px)] flex-col gap-0.5 overflow-y-auto overscroll-contain p-2"
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

export interface LiquidGlassMenuItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  /** Leading icon rendered before the label. */
  icon?: React.ReactNode;
  /** Keyboard shortcut hint rendered on the right. */
  shortcut?: string;
  /** Shows a trailing check mark when true. */
  checked?: boolean;
  /** Renders the item in destructive red. */
  destructive?: boolean;
  /** Closes the menu after selection. @default true */
  closeOnSelect?: boolean;
  /** Called when the item is chosen via click, keyboard, or slide-release. */
  onSelect?: () => void;
}

export function LiquidGlassMenuItem({
  children,
  icon,
  shortcut,
  checked = false,
  destructive = false,
  disabled = false,
  closeOnSelect = true,
  onSelect,
  onClick,
  className,
  role,
  ...rest
}: LiquidGlassMenuItemProps) {
  const { setOpen, triggerRef } = useMenuContext();

  return (
    <button
      type="button"
      data-glass-menu-item="true"
      data-checked={checked ? "true" : undefined}
      role={role ?? "menuitem"}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={(e) => {
        onClick?.(e);
        if (disabled) return;
        onSelect?.();
        if (closeOnSelect) {
          setOpen(false);
          triggerRef.current?.focus();
        }
      }}
      className={cn(
        "group relative flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-[14px] px-3 text-left text-[15px] font-medium outline-none transition-colors duration-100 hover:bg-black/[0.07] focus-visible:bg-black/[0.08] focus-visible:ring-2 focus-visible:ring-[#3291FF]/70 active:bg-black/[0.11] disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-white/[0.11] dark:focus-visible:bg-white/[0.13] dark:active:bg-white/[0.16]",
        destructive
          ? "text-[#FF3B30] dark:text-[#FF453A]"
          : "text-neutral-900 dark:text-white",
        className
      )}
      {...rest}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        {icon ? (
          <span className="inline-flex size-[18px] shrink-0 items-center justify-center [&_svg]:size-[18px]">
            {icon}
          </span>
        ) : null}
        <span className="truncate">{children}</span>
      </span>

      <span className="flex shrink-0 items-center gap-2">
        {checked ? (
          <Check aria-hidden="true" className="size-4 shrink-0" />
        ) : null}
        {shortcut ? (
          <span className="text-xs font-normal opacity-55">{shortcut}</span>
        ) : null}
      </span>
    </button>
  );
}

export function LiquidGlassMenuSeparator({
  className,
  ...props
}: React.HTMLAttributes<HTMLHRElement>) {
  return (
    <hr
      className={cn(
        "mx-2.5 my-1 h-px border-0 bg-black/10 dark:bg-white/12",
        className
      )}
      {...props}
    />
  );
}

export function LiquidGlassMenuLabel({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "px-3 pt-1.5 pb-1 text-xs font-medium tracking-wide text-neutral-500 dark:text-neutral-400",
        className
      )}
      {...props}
    />
  );
}
