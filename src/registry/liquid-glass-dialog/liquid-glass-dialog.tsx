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
import { LiquidGlassLens } from "@/registry/liquid-glass-webgpu/webgpu-lens";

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
  modal: boolean | "trap-focus";
  close: (returnValue?: string) => void;
  setReturnValue: (value: string) => void;
};

const DialogContext = createContext<DialogContextValue>({
  alert: false,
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

const DIM = 0.3;
const PANE_RADIUS = 38;
const MOTION =
  "[transition:opacity_.2s_ease-out,scale_.6s_linear(0,0.094,0.303,0.54,0.752,0.914,1.02,1.076,1.094,1.089,1.07,1.048,1.027,1.011,1,0.993,0.991,0.991,0.993,0.995,1)] data-[starting-style]:scale-[0.92] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[ending-style]:[transition:opacity_.15s_cubic-bezier(0.23,1,0.32,1),scale_.15s_cubic-bezier(0.23,1,0.32,1)] motion-reduce:scale-100!";
const PANE_LAYOUT =
  "flex flex-col gap-4 rounded-[38px] px-[22px] pt-[23px] pb-3.5";
const WIDTH = {
  dialog: "w-[min(28rem,calc(100%-2rem))]",
  alert: "w-[min(20rem,calc(100%-2rem))]",
};

export type LiquidGlassDialogContentProps = {
  children?: React.ReactNode;
  className?: string;
  /** Backdrop dim opacity (0–1). @default 0.3 */
  dim?: number;
  /** Keep the dialog and dim inside the nearest parent container instead of portaling to body. @default false */
  inline?: boolean;
  /** Translucent tint opacity on the glass pane (0–1). @default 0.4 */
  tint?: number;
  /** SVG blur level inside the refraction filter. @default 1.5 */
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
  const { alert, close, modal } = useContext(DialogContext);
  const popupRef = useRef<HTMLDivElement | null>(null);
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

  useLayoutEffect(() => {
    if (!popupEl) return;
    const measure = () => {
      const w = Math.max(120, Math.round(popupEl.offsetWidth));
      const h = Math.max(96, Math.round(popupEl.offsetHeight));
      setBox((prev) =>
        prev.width === w && prev.height === h ? prev : { width: w, height: h }
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(popupEl);
    return () => ro.disconnect();
  }, [popupEl]);

  const Portal = alert ? AlertDialogPrimitive.Portal : DialogPrimitive.Portal;
  const Backdrop = alert
    ? AlertDialogPrimitive.Backdrop
    : DialogPrimitive.Backdrop;
  const Popup = alert ? AlertDialogPrimitive.Popup : DialogPrimitive.Popup;

  const place = inline ? "absolute z-50" : "fixed z-50";
  const within = inline
    ? "max-h-[calc(100%-2rem)]"
    : "max-h-[calc(100dvh-2rem)]";

  const clampedRadius = Math.max(
    8,
    Math.min(radius, Math.floor(Math.min(box.width, box.height) / 2) - 1)
  );
  const clampedTint = Math.max(0, Math.min(1, tint));

  const content = (
    <>
      {modal !== false && dim > 0 && (
        <Backdrop
          className={`${place} inset-0 m-0 size-auto border-0 p-0 transition-opacity duration-200 ease-out data-[ending-style]:opacity-0 data-[ending-style]:duration-150 data-[starting-style]:opacity-0`}
          style={{
            backgroundColor: `rgba(0, 0, 0, ${Math.min(1, dim)})`,
          }}
        />
      )}
      <Popup
        ref={setPopupNode}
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
          MOTION,
          className
        )}
        style={{
          borderRadius: clampedRadius,
          ["--glass-pane-tint" as string]: clampedTint,
        }}
        {...rest}
      >
        <LiquidGlassLens
          hostRef={popupRef}
          material="tinted"
          tint={clampedTint}
          radius={clampedRadius}
          blur={blur}
          refractionLevel={refractionLevel}
          specularOpacity={specularOpacity}
          specularSaturation={specularSaturation}
          pad={40}
          onReadyChange={setGpuReady}
        />

        {/* Fallback glass pane when GPU unavailable */}
        {!gpuReady && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-white/[var(--glass-pane-tint)] shadow-[0_28px_70px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.65),inset_0_-1px_0_rgba(0,0,0,0.06)] ring-1 ring-black/10 backdrop-blur-xl dark:bg-zinc-900/[var(--glass-pane-tint)] dark:shadow-[0_28px_70px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(255,255,255,0.06)] dark:ring-white/15"
            style={{ borderRadius: clampedRadius }}
          />
        )}

        {children}
      </Popup>
    </>
  );

  if (inline) {
    return (
      <>
        <span ref={setMarkerNode} className="hidden" aria-hidden="true" />
        {inlineContainer ? (
          <Portal container={inlineContainer}>{content}</Portal>
        ) : null}
      </>
    );
  }

  return <Portal>{content}</Portal>;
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
