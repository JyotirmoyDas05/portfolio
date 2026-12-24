"use client";

import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import type * as React from "react";
import {
  Children,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  LiquidGlassButton,
  type LiquidGlassButtonProps,
} from "@/registry/liquid-glass-button/liquid-glass-button";
import { captureDomSnapshot } from "@/registry/liquid-glass-webgpu/webgpu-dom-snapshot";
import {
  type AnyGlassSurface,
  ensureGlassRuntime,
  isGlassGpuSupported,
} from "@/registry/liquid-glass-webgpu/webgpu-engine";
import {
  applyPresence,
  clamp,
  createLightTracker,
  createSpring,
  type GlassMaterialPreset,
  lerp,
  MATERIAL_THICK,
  type RgbaTuple,
  smoothstep,
  type SpringState,
  stepLightTracker,
  stepSpringState,
  tintedMaterial,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

export type DialogCloseResult = {
  reason: string;
  returnValue: string;
};

export type DialogController = {
  open: () => Promise<DialogCloseResult>;
  close: (returnValue?: string) => void;
  /** @internal */
  _subscribe: (listener: (open: boolean) => void) => () => void;
  /** @internal */
  _resolve: (reason: string, returnValue?: string) => void;
};

/**
 * Creates an imperative controller that opens a dialog from anywhere and
 * resolves when it closes with the close reason and optional `returnValue`.
 */
export function createDialogController(): DialogController {
  let listener: ((open: boolean) => void) | null = null;
  let pendingResolve: ((result: DialogCloseResult) => void) | null = null;

  return {
    open: () =>
      new Promise<DialogCloseResult>((resolve) => {
        pendingResolve = resolve;
        listener?.(true);
      }),
    close: (returnValue = "") => {
      listener?.(false);
      pendingResolve?.({ reason: "imperative-action", returnValue });
      pendingResolve = null;
    },
    _subscribe: (fn) => {
      listener = fn;
      return () => {
        if (listener === fn) listener = null;
      };
    },
    _resolve: (reason, returnValue = "") => {
      pendingResolve?.({ reason, returnValue });
      pendingResolve = null;
    },
  };
}

export const createAlertDialogController = createDialogController;

export type ConfirmController = (() => Promise<boolean>) & {
  controller: DialogController;
};

/**
 * Creates a queued confirmation prompt backed by an alert dialog controller.
 * Resolves `true` when closed via a button with `value="confirm"`, `false` otherwise.
 */
export function createConfirm(): ConfirmController {
  const controller = createAlertDialogController();
  let queue: Promise<boolean> = Promise.resolve(false);

  const ask = () => {
    const next = queue
      .catch(() => false)
      .then(async () => {
        const result = await controller.open();
        return result.returnValue === "confirm";
      });
    queue = next;
    return next;
  };

  return Object.assign(ask, { controller });
}

type DialogContextValue = {
  alert: boolean;
  open: boolean;
  modal: boolean | "trap-focus";
  close: (returnValue?: string) => void;
  setReturnValue: (value: string) => void;
};

const DialogContext = createContext<DialogContextValue>({
  alert: false,
  open: false,
  modal: true,
  close: () => {},
  setReturnValue: () => {},
});

export type LiquidGlassDialogProps = {
  children?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (
    open: boolean,
    details: { reason: string; returnValue: string }
  ) => void;
  /** Makes it an alert dialog (`role="alertdialog"`, stays open on outside press). */
  alert?: boolean;
  /** `true` locks scroll and traps focus, `"trap-focus"` keeps page scrollable, `false` is non-modal. */
  modal?: boolean | "trap-focus";
  /** Imperative controller from `createDialogController()` or `createConfirm().controller`. */
  controller?: DialogController;
  /** Whether clicking outside or pressing Escape closes the dialog. */
  dismissible?: boolean;
};

export function LiquidGlassDialog({
  children,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  alert = false,
  modal = true,
  controller,
  dismissible = true,
}: LiquidGlassDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;
  const returnValueRef = useRef("");

  useEffect(() => {
    if (!controller) return;
    return controller._subscribe((nextOpen) => {
      if (nextOpen) {
        returnValueRef.current = "";
      }
      if (!isControlled) {
        setUncontrolledOpen(nextOpen);
      }
      onOpenChange?.(nextOpen, {
        reason: "imperative-action",
        returnValue: returnValueRef.current,
      });
    });
  }, [controller, isControlled, onOpenChange]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails?: { reason?: string }) => {
      const reason = eventDetails?.reason ?? "none";
      if (
        !nextOpen &&
        !dismissible &&
        (reason === "outside-press" || reason === "escape-key")
      ) {
        return;
      }
      if (nextOpen) {
        returnValueRef.current = "";
      }
      if (!isControlled) {
        setUncontrolledOpen(nextOpen);
      }
      const returnValue = nextOpen ? "" : returnValueRef.current;
      onOpenChange?.(nextOpen, { reason, returnValue });
      if (!nextOpen) {
        controller?._resolve(reason, returnValue);
      }
    },
    [controller, dismissible, isControlled, onOpenChange]
  );

  const close = useCallback(
    (returnValue = "") => {
      returnValueRef.current = returnValue;
      handleOpenChange(false, { reason: "close-press" });
    },
    [handleOpenChange]
  );

  const setReturnValue = useCallback((value: string) => {
    returnValueRef.current = value;
  }, []);

  const contextValue: DialogContextValue = {
    alert,
    open: isOpen,
    modal,
    close,
    setReturnValue,
  };

  if (alert) {
    return (
      <DialogContext.Provider value={contextValue}>
        <AlertDialogPrimitive.Root
          open={isOpen}
          onOpenChange={(next, details) => handleOpenChange(next, details)}
        >
          {children}
        </AlertDialogPrimitive.Root>
      </DialogContext.Provider>
    );
  }

  return (
    <DialogContext.Provider value={contextValue}>
      <DialogPrimitive.Root
        open={isOpen}
        modal={modal}
        onOpenChange={(next, details) => handleOpenChange(next, details)}
      >
        {children}
      </DialogPrimitive.Root>
    </DialogContext.Provider>
  );
}

export type LiquidGlassDialogTriggerProps = {
  children?: React.ReactNode;
  asChild?: boolean;
  className?: string;
  disabled?: boolean;
} & Pick<
  LiquidGlassButtonProps,
  | "material"
  | "size"
  | "icon"
  | "iconPosition"
  | "tint"
  | "pull"
  | "tempo"
  | "blur"
  | "specularOpacity"
  | "specularSaturation"
  | "refractionLevel"
> &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className">;

export function LiquidGlassDialogTrigger({
  children,
  asChild = false,
  className,
  material = "clear",
  size = "md",
  icon,
  iconPosition = "start",
  tint,
  pull = true,
  tempo,
  blur = 0.35,
  specularOpacity = 0.5,
  specularSaturation = 6,
  refractionLevel = 0.85,
  disabled = false,
  ...rest
}: LiquidGlassDialogTriggerProps) {
  const { alert } = useContext(DialogContext);
  const TriggerPrimitive = alert
    ? AlertDialogPrimitive.Trigger
    : DialogPrimitive.Trigger;

  if (asChild) {
    const child = Children.only(children) as React.ReactElement;
    return <TriggerPrimitive render={child} disabled={disabled} {...rest} />;
  }

  return (
    <TriggerPrimitive
      disabled={disabled}
      render={
        <LiquidGlassButton
          type="button"
          className={className}
          material={material}
          size={size}
          icon={icon}
          iconPosition={iconPosition}
          tint={tint}
          pull={pull}
          tempo={tempo}
          blur={blur}
          specularOpacity={specularOpacity}
          specularSaturation={specularSaturation}
          refractionLevel={refractionLevel}
        />
      }
      {...rest}
    >
      {children}
    </TriggerPrimitive>
  );
}

const DIM = 0.28;
const PANE_RADIUS = 38;
const BLUR_WHILE_FORMING = 10;
const PANE_LAYOUT = "rounded-[38px] px-[22px] pt-[23px] pb-3.5";
const WIDTH = {
  dialog: "w-[min(28rem,calc(100%-2rem))]",
  alert: "w-[min(20rem,calc(100%-2rem))]",
};

export type LiquidGlassDialogContentProps = {
  children?: React.ReactNode;
  className?: string;
  /** Backdrop dim opacity (0–1). @default 0.28 */
  dim?: number;
  /** Keep the dialog and dim inside the nearest parent container instead of portaling to body. @default false */
  inline?: boolean;
  /** Translucent tint opacity on the glass pane (0–1). @default 0.4 */
  tint?: number;
  /** Blur multiplier relative to rust-glass thick modal blur (1.5 = default 15.4pt). @default 1.5 */
  blur?: number;
  /** Specular highlight opacity. @default 0.45 */
  specularOpacity?: number;
  /** Specular saturation multiplier. @default 6 */
  specularSaturation?: number;
  /** Refraction intensity multiplier. @default 1.15 */
  refractionLevel?: number;
  /** Bezel width for edge refraction in px. @default 28 */
  bezelWidth?: number;
  /** Simulated glass thickness in px. @default 95 */
  glassThickness?: number;
  /** Corner radius in px (matches `rounded-[38px]`). @default 38 */
  radius?: number;
  initialFocus?: React.ComponentProps<
    typeof DialogPrimitive.Popup
  >["initialFocus"];
  finalFocus?: React.ComponentProps<typeof DialogPrimitive.Popup>["finalFocus"];
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
} & Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "children" | "className" | "onKeyDown"
>;

export function LiquidGlassDialogContent({
  children,
  className = "",
  dim = DIM,
  inline = false,
  tint = 0.4,
  blur = 1.5,
  specularOpacity = 0.45,
  specularSaturation = 6,
  refractionLevel = 1.15,
  bezelWidth = 28,
  glassThickness = 95,
  radius = PANE_RADIUS,
  onKeyDown,
  ...rest
}: LiquidGlassDialogContentProps) {
  void bezelWidth;
  void glassThickness;
  const { alert, close, modal, open } = useContext(DialogContext);
  const [prevOpen, setPrevOpen] = useState(open);
  const [present, setPresent] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open && !present) setPresent(true);
  }

  const popupRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const fallbackPaneRef = useRef<HTMLSpanElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapRef = useRef<HTMLCanvasElement | null>(null);
  const springRef = useRef<SpringState | null>(null);

  const [popupEl, setPopupEl] = useState<HTMLDivElement | null>(null);
  const [gpuReady, setGpuReady] = useState(false);
  const [inlineContainer, setInlineContainer] = useState<HTMLElement | null>(
    null
  );
  const [box, setBox] = useState({ width: alert ? 320 : 448, height: 240 });

  const setPopupNode = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node;
    setPopupEl(node);
  }, []);

  const setMarkerNode = useCallback((el: HTMLSpanElement | null) => {
    setInlineContainer(el?.parentElement ?? null);
  }, []);

  const clampedRadius = Math.max(
    8,
    Math.min(radius, Math.floor(Math.min(box.width, box.height) / 2) - 1)
  );
  const clampedTint = Math.max(0, Math.min(1, tint));
  const clampedDim = Math.max(0, Math.min(1, dim));

  const cfgRef = useRef({
    open,
    dim: clampedDim,
    tint: clampedTint,
    blur,
    specularOpacity,
    specularSaturation,
    refractionLevel,
    radius: clampedRadius,
    wake: () => {},
    markDirty: () => {},
  });

  useEffect(() => {
    const cfg = cfgRef.current;
    cfg.open = open;
    cfg.dim = clampedDim;
    cfg.tint = clampedTint;
    cfg.blur = blur;
    cfg.specularOpacity = specularOpacity;
    cfg.specularSaturation = specularSaturation;
    cfg.refractionLevel = refractionLevel;
    cfg.radius = clampedRadius;
    cfg.wake();
  });

  useLayoutEffect(() => {
    if (!popupEl) return;
    const measure = () => {
      const w = Math.max(120, Math.round(popupEl.offsetWidth));
      const h = Math.max(96, Math.round(popupEl.offsetHeight));
      setBox((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
      cfgRef.current.markDirty();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(popupEl);
    return () => ro.disconnect();
  }, [popupEl]);

  useEffect(() => {
    if (!present || !isGlassGpuSupported()) return;
    let alive = true;
    void ensureGlassRuntime().then((rt) => {
      if (alive && rt) setGpuReady(true);
    });
    return () => {
      alive = false;
    };
  }, [present]);

  useEffect(() => {
    if (!present) {
      springRef.current = null;
      return;
    }

    const cfg = cfgRef.current;
    if (!springRef.current) {
      springRef.current = createSpring(0);
    }
    const spring = springRef.current;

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
    let prevRectKey = "";
    const lightTracker = createLightTracker();

    const wake = () => {
      if (!raf && !cancelled) {
        raf = requestAnimationFrame(draw);
      }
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

      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const isOpen = cfg.open;
      // Match rust-glass modal(): open (0.42, 0.72), close (0.28, 1.0).
      const response = reducedMotion ? 0.14 : isOpen ? 0.42 : 0.28;
      const damping = reducedMotion ? 1 : isOpen ? 0.72 : 1;
      const moving = stepSpringState(
        spring,
        isOpen ? 1 : 0,
        response,
        damping,
        dt,
        0.002
      );
      const t = spring.value;
      if (!isOpen && t < 0.004) {
        setPresent(false);
        return;
      }

      const k = clamp(t, 0, 1);
      const scale = reducedMotion ? 1 : lerp(1.16, 1, t);
      const show = smoothstep(0.35, 1, k);
      const formingBlur = reducedMotion ? 0 : BLUR_WHILE_FORMING * (1 - show);

      if (backdropRef.current) {
        backdropRef.current.style.backgroundColor = `rgba(0, 0, 0, ${(cfg.dim * k).toFixed(4)})`;
      }

      if (bodyRef.current) {
        bodyRef.current.style.opacity = show.toFixed(4);
        bodyRef.current.style.filter =
          formingBlur > 0.1 ? `blur(${formingBlur.toFixed(2)}px)` : "";
      }

      if (fallbackPaneRef.current) {
        const fb = fallbackPaneRef.current;
        if (surfaceReady) {
          fb.style.display = "none";
        } else {
          fb.style.display = "block";
          fb.style.opacity = k.toFixed(4);
          fb.style.transform = `scale(${scale.toFixed(4)})`;
        }
      }

      let lightMoving = false;
      let adaptMoving = false;
      const popup = popupRef.current;
      const canvas = canvasRef.current;

      if (surfaceReady && surface && popup && canvas && k > 0.001) {
        const rect = popup.getBoundingClientRect();
        const w = Math.max(120, popup.offsetWidth || rect.width);
        const h = Math.max(96, popup.offsetHeight || rect.height);
        const padX = Math.ceil(w * 0.1 + 92);
        const padY = Math.ceil(h * 0.1 + 92);
        const cw = w + padX * 2;
        const ch = h + padY * 2;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const pw = Math.max(1, Math.round(cw * dpr));
        const ph = Math.max(1, Math.round(ch * dpr));

        canvas.style.left = `${-padX}px`;
        canvas.style.top = `${-padY}px`;
        canvas.style.width = `${cw}px`;
        canvas.style.height = `${ch}px`;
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

        const sw = w * scale;
        const sh = h * scale;
        const shapeX = padX + (w - sw) * 0.5;
        const shapeY = padY + (h - sh) * 0.5;
        const shapeRadius = Math.max(
          8,
          Math.min(cfg.radius * scale, Math.min(sw, sh) * 0.5 - 1)
        );

        if (resized || backdropDirty || moving) {
          backdropDirty = false;
          let snap = snapRef.current;
          if (!snap) {
            snap = document.createElement("canvas");
            snapRef.current = snap;
          }
          const excludes: Element[] = [popup, canvas];
          if (backdropRef.current) excludes.push(backdropRef.current);
          captureDomSnapshot(snap, {
            left: rect.left - padX,
            top: rect.top - padY,
            width: cw,
            height: ch,
            dpr,
            exclude: excludes,
            onStale: markDirty,
          });
          surface.uploadBackdrop(snap, [
            shapeX * dpr,
            shapeY * dpr,
            (shapeX + sw) * dpr,
            (shapeY + sh) * dpr,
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
        let baseMat: GlassMaterialPreset = {
          ...MATERIAL_THICK,
          blur: MATERIAL_THICK.blur * 1.4 * Math.max(0, cfg.blur / 1.5),
        };
        if (cfg.tint > 0.002) {
          const tintRgba: RgbaTuple = isDark
            ? [0.11, 0.11, 0.13, cfg.tint * 0.78]
            : [1, 1, 1, cfg.tint * 0.78];
          baseMat = tintedMaterial(baseMat, tintRgba);
        }
        // Keep specular rim crisp on modal panes after tintedMaterial.
        baseMat = {
          ...baseMat,
          rim: 1,
          rimWidth: 1.15,
          rimBase: 0.42,
          innerGlow: 0.24,
          darkEdge: 0.14,
        };
        const preset = applyPresence(baseMat, k);

        const res = surface.render(
          pw,
          ph,
          {
            material: "tinted",
            preset,
            dpr,
            blur: 0.35,
            refractionLevel: cfg.refractionLevel,
            specularOpacity: cfg.specularOpacity,
            specularSaturation: cfg.specularSaturation,
            fuse: 0,
            initialDark: isDark,
            adaptive: true,
            opacity: k,
            cursorDir: [lightTracker.x, lightTracker.y],
            cursorMix: lightTracker.mix,
            timeSec: now * 0.001,
            dtSec: dt,
          },
          [
            {
              x: shapeX,
              y: shapeY,
              width: sw,
              height: sh,
              radius: shapeRadius,
            },
          ]
        );
        adaptMoving = res.moving;
      }

      if (moving || lightMoving || adaptMoving) {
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
      if (e.pointerType !== "mouse") return;
      cursorX = e.clientX;
      cursorY = e.clientY;
      cursorActive = true;
      const el = popupRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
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
      mo.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", markDirty, { capture: true });
      window.removeEventListener("resize", markDirty);
      surface?.destroy();
    };
  }, [present, gpuReady]);

  const Portal = alert ? AlertDialogPrimitive.Portal : DialogPrimitive.Portal;
  const Backdrop = alert
    ? AlertDialogPrimitive.Backdrop
    : DialogPrimitive.Backdrop;
  const Popup = alert ? AlertDialogPrimitive.Popup : DialogPrimitive.Popup;

  const place = inline ? "absolute z-50" : "fixed z-50";
  const within = inline
    ? "max-h-[calc(100%-2rem)]"
    : "max-h-[calc(100dvh-2rem)]";

  if (!present) {
    return inline ? (
      <span ref={setMarkerNode} className="hidden" aria-hidden="true" />
    ) : null;
  }

  const content = (
    <>
      {modal !== false && dim > 0 && (
        <Backdrop
          ref={backdropRef}
          hidden={!present}
          className={`${place} inset-0 m-0 size-auto border-0 p-0`}
          style={{
            backgroundColor: "rgba(0, 0, 0, 0)",
            pointerEvents: open ? undefined : "none",
          }}
        />
      )}
      <Popup
        ref={setPopupNode}
        hidden={!present}
        onSubmitCapture={(event) => {
          const target = event.target;
          if (
            target instanceof HTMLFormElement &&
            target.getAttribute("method")?.toLowerCase() === "dialog"
          ) {
            event.preventDefault();
            const submitter = (event.nativeEvent as SubmitEvent).submitter as
              | HTMLButtonElement
              | HTMLInputElement
              | null;
            close(submitter?.value ?? "");
          }
        }}
        onKeyDown={(event) => {
          if (event.metaKey && event.key === ".") {
            event.preventDefault();
            event.currentTarget.dispatchEvent(
              new KeyboardEvent("keydown", {
                key: "Escape",
                code: "Escape",
                bubbles: true,
                cancelable: true,
              })
            );
          }
          onKeyDown?.(event);
        }}
        className={cn(
          "group/glass",
          place,
          "inset-0 m-auto h-fit isolate text-[15px] text-neutral-900 outline-none dark:text-white",
          within,
          WIDTH[alert ? "alert" : "dialog"],
          PANE_LAYOUT,
          className
        )}
        style={{
          borderRadius: clampedRadius,
          pointerEvents: open ? undefined : "none",
          ["--glass-pane-tint" as string]: clampedTint,
        }}
        {...rest}
      >
        {gpuReady && (
          <canvas
            ref={canvasRef}
            data-glass-webgpu-canvas=""
            className="pointer-events-none absolute -z-10"
          />
        )}

        <span
          ref={fallbackPaneRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-white/[var(--glass-pane-tint)] shadow-[0_28px_70px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.65),inset_0_-1px_0_rgba(0,0,0,0.06)] ring-1 ring-black/10 backdrop-blur-xl dark:bg-zinc-900/[var(--glass-pane-tint)] dark:shadow-[0_28px_70px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(255,255,255,0.06)] dark:ring-white/15"
          style={{
            borderRadius: clampedRadius,
            opacity: 0,
            transform: "scale(1.16)",
            transformOrigin: "center",
          }}
        />

        <div
          ref={bodyRef}
          className={cn(
            "flex flex-col gap-4 overflow-y-auto overscroll-contain",
            inline ? "max-h-[calc(100%-3rem)]" : "max-h-[calc(100dvh-5rem)]"
          )}
          style={{ opacity: 0, filter: `blur(${BLUR_WHILE_FORMING}px)` }}
        >
          {children}
        </div>
      </Popup>
    </>
  );

  if (inline) {
    return (
      <>
        <span ref={setMarkerNode} className="hidden" aria-hidden="true" />
        {inlineContainer ? (
          <Portal keepMounted container={inlineContainer}>
            {content}
          </Portal>
        ) : null}
      </>
    );
  }

  return <Portal keepMounted>{content}</Portal>;
}

export function LiquidGlassDialogIcon({
  className = "",
  ...rest
}: { className?: string } & Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "className"
>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "-mb-1 flex size-12 shrink-0 items-center justify-center rounded-full bg-current/8 [&_svg]:size-6 [&_svg]:shrink-0",
        className
      )}
      {...rest}
    />
  );
}

export function LiquidGlassDialogTitle({
  className = "",
  ...rest
}: { className?: string } & Omit<
  React.ComponentProps<typeof DialogPrimitive.Title>,
  "className"
>) {
  const { alert } = useContext(DialogContext);
  const Title = alert ? AlertDialogPrimitive.Title : DialogPrimitive.Title;
  return (
    <Title
      className={cn(
        "text-[17px] leading-[22px] font-semibold text-pretty",
        className
      )}
      {...rest}
    />
  );
}

export function LiquidGlassDialogDescription({
  className = "",
  ...rest
}: { className?: string } & Omit<
  React.ComponentProps<typeof DialogPrimitive.Description>,
  "className"
>) {
  const { alert } = useContext(DialogContext);
  const Description = alert
    ? AlertDialogPrimitive.Description
    : DialogPrimitive.Description;
  return (
    <Description
      className={cn(
        "-mt-2.5 text-[15px] leading-5 text-pretty opacity-70",
        className
      )}
      {...rest}
    />
  );
}

export function LiquidGlassDialogFooter({
  className = "",
  stack,
  children,
  ...rest
}: { className?: string; stack?: boolean } & Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "className"
>) {
  const stacked = stack ?? Children.toArray(children).length > 2;
  const layout = stacked
    ? "flex-col-reverse"
    : "flex-wrap-reverse *:grow *:basis-[calc(50%-5px)]";
  return (
    <div
      className={cn("-mx-2 mt-2.5 flex gap-2.5", layout, className)}
      {...rest}
    >
      {children}
    </div>
  );
}

const ACTION =
  "inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold whitespace-nowrap outline-none transition-[background-color,scale,filter] duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF] active:scale-[0.97] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-40 data-[pending]:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0";

const LOOK = {
  quiet: "bg-current/10 hover:bg-current/15",
  solid:
    "bg-[#0088ff] text-white hover:brightness-95 dark:bg-[#0091ff] dark:hover:brightness-110",
  destructive:
    "bg-neutral-900/10 text-[#ff383c] hover:bg-neutral-900/15 dark:bg-white/10 dark:text-[#ff4245] dark:hover:bg-white/15",
};

export type LiquidGlassDialogCloseProps = {
  variant?: "quiet" | "solid" | "destructive";
  className?: string;
  value?: string;
  action?: () => unknown;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className" | "value">;

export function LiquidGlassDialogClose({
  variant = "quiet",
  className = "",
  type = "button",
  value,
  action,
  onClick,
  disabled,
  children,
  ...rest
}: LiquidGlassDialogCloseProps) {
  const { alert, close, setReturnValue } = useContext(DialogContext);
  const [pending, setPending] = useState(false);
  const look = cn(ACTION, LOOK[variant], className);

  if (type === "submit") {
    return (
      <button
        type="submit"
        value={value}
        disabled={disabled || pending}
        onClick={(e) => {
          if (value) setReturnValue(value);
          onClick?.(e);
        }}
        className={look}
        {...rest}
      >
        {children}
      </button>
    );
  }

  const ClosePrimitive = alert
    ? AlertDialogPrimitive.Close
    : DialogPrimitive.Close;

  if (action) {
    return (
      <button
        type="button"
        disabled={disabled || pending}
        data-pending={pending ? "" : undefined}
        onClick={async (e) => {
          if (value) setReturnValue(value);
          onClick?.(e);
          setPending(true);
          try {
            await action();
            close(value);
          } finally {
            setPending(false);
          }
        }}
        className={look}
        {...rest}
      >
        {children}
      </button>
    );
  }

  return (
    <ClosePrimitive
      disabled={disabled}
      onClick={(e) => {
        if (value) setReturnValue(value);
        onClick?.(e);
      }}
      className={look}
      {...rest}
    >
      {children}
    </ClosePrimitive>
  );
}

export {
  LiquidGlassDialog as GlassDialog,
  LiquidGlassDialogClose as GlassDialogClose,
  LiquidGlassDialogContent as GlassDialogContent,
  LiquidGlassDialogDescription as GlassDialogDescription,
  LiquidGlassDialogFooter as GlassDialogFooter,
  LiquidGlassDialogIcon as GlassDialogIcon,
  LiquidGlassDialogTitle as GlassDialogTitle,
  LiquidGlassDialogTrigger as GlassDialogTrigger,
};

export default LiquidGlassDialog;
