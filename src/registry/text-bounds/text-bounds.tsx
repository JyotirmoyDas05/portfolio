"use client";

import { cn } from "cn";
import {
  AnimatePresence,
  motion,
  type MotionValue,
  motionValue,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import type React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

export type TextBoundsColor =
  | "blue"
  | "amber"
  | "teal"
  | "gold"
  | "pink"
  | "violet";

export type TextBoundsCardPlacement = "above" | "below";

const FRAME_COLORS: Record<
  TextBoundsColor,
  { border: string; bg: string; badge: string; textGlow: string }
> = {
  blue: {
    border: "border-blue-500 dark:border-blue-400",
    bg: "bg-blue-500/12 dark:bg-blue-400/14",
    badge: "bg-blue-500 text-white dark:bg-blue-400 dark:text-zinc-950",
    textGlow: "text-blue-700 dark:text-blue-200",
  },
  amber: {
    border: "border-amber-500 dark:border-amber-400",
    bg: "bg-amber-500/12 dark:bg-amber-400/14",
    badge: "bg-amber-500 text-zinc-950 dark:bg-amber-400 dark:text-zinc-950",
    textGlow: "text-amber-700 dark:text-amber-200",
  },
  teal: {
    border: "border-teal-500 dark:border-teal-400",
    bg: "bg-teal-500/12 dark:bg-teal-400/14",
    badge: "bg-teal-500 text-white dark:bg-teal-400 dark:text-zinc-950",
    textGlow: "text-teal-700 dark:text-teal-200",
  },
  gold: {
    border: "border-orange-500 dark:border-amber-400",
    bg: "bg-orange-500/12 dark:bg-amber-400/14",
    badge: "bg-orange-500 text-white dark:bg-amber-400 dark:text-zinc-950",
    textGlow: "text-orange-700 dark:text-amber-200",
  },
  pink: {
    border: "border-pink-500 dark:border-pink-400",
    bg: "bg-pink-500/12 dark:bg-pink-400/14",
    badge: "bg-pink-500 text-white dark:bg-pink-400 dark:text-zinc-950",
    textGlow: "text-pink-700 dark:text-pink-200",
  },
  violet: {
    border: "border-violet-500 dark:border-violet-400",
    bg: "bg-violet-500/12 dark:bg-violet-400/14",
    badge: "bg-violet-500 text-white dark:bg-violet-400 dark:text-zinc-950",
    textGlow: "text-violet-700 dark:text-violet-200",
  },
};

// Built-in Web Audio hover tick for cards
let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let unlockBound = false;
let lastTickAt = 0;

function ensureHoverAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;

    audioCtx = new AudioContextClass();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.25;
    masterGain.connect(audioCtx.destination);

    noiseBuffer = audioCtx.createBuffer(
      1,
      Math.floor(0.05 * audioCtx.sampleRate),
      audioCtx.sampleRate
    );
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < channel.length; i++) {
      channel[i] = Math.random() * 2 - 1;
    }
  }
  return audioCtx;
}

function bindHoverAudioUnlock() {
  if (typeof window === "undefined" || unlockBound) return;
  unlockBound = true;

  const unlock = () => {
    void ensureHoverAudio()?.resume();
  };

  window.addEventListener("pointerdown", unlock, {
    passive: true,
    capture: true,
  });
  window.addEventListener("keydown", unlock, { capture: true });
}

function playHoverTick() {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const ctx = audioCtx;
  if (!ctx || !masterGain || !noiseBuffer || ctx.state !== "running") return;

  const now = ctx.currentTime;
  if (now - lastTickAt < 0.03) return;
  lastTickAt = now;

  const jitter = 1 + (Math.random() - 0.5) * 0.06;

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 3500;
  filter.Q.value = 1;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.4, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
  noise.connect(filter).connect(noiseGain).connect(masterGain);
  noise.start(now);
  noise.stop(now + 0.012);

  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1700 * jitter, now);
  osc.frequency.exponentialRampToValueAtTime(1100 * jitter, now + 0.02);
  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(0.22, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
  osc.connect(oscGain).connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.02);
}

// Self-contained rolling digit counter for the W × H badge
const DIGIT_TRANSITION = {
  type: "spring" as const,
  stiffness: 280,
  damping: 18,
  mass: 0.3,
};

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function RollingDigitCell({
  mv,
  digit,
  height,
}: {
  mv: MotionValue<number>;
  digit: number;
  height: number;
}) {
  const uniqueId = useId();
  const y = useTransform(mv, (latest) => {
    const placeValue = latest % 10;
    const offset = (10 + digit - placeValue) % 10;
    let memo = offset * height;
    if (offset > 5) memo -= 10 * height;
    return memo;
  });

  return (
    <motion.span
      style={{ y }}
      layoutId={`${uniqueId}-${digit}`}
      transition={DIGIT_TRANSITION}
      className="absolute inset-0 flex items-center justify-center"
    >
      {digit}
    </motion.span>
  );
}

function RollingDigit({ value, place }: { value: number; place: number }) {
  const valueRounded = Math.floor(value / place) % 10;
  const initial = motionValue(valueRounded);
  const animated = useSpring(initial, DIGIT_TRANSITION);
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(10);

  useLayoutEffect(() => {
    if (ref.current) {
      const h = ref.current.getBoundingClientRect().height;
      if (h > 0) setHeight(h);
    }
  }, []);

  useEffect(() => {
    animated.set(valueRounded);
  }, [animated, valueRounded]);

  return (
    <div
      ref={ref}
      className="relative inline-block w-[1ch] overflow-x-visible overflow-y-clip leading-none tabular-nums"
    >
      <div className="invisible">0</div>
      {DIGITS.map((d) => (
        <RollingDigitCell key={d} mv={animated} digit={d} height={height} />
      ))}
    </div>
  );
}

function RollingNumber({ value }: { value: number }) {
  const abs = Math.abs(Math.round(value));
  const digits = abs.toString().split("");
  const places = digits.map((_, i) => 10 ** (digits.length - i - 1));

  return (
    <span className="inline-flex items-center">
      {places.map((place) => (
        <RollingDigit key={place} value={abs} place={place} />
      ))}
    </span>
  );
}

type SelectionBoxState = {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  color: TextBoundsColor;
};

type FloaterPayload = {
  id: string;
  placement: TextBoundsCardPlacement;
  content: React.ReactNode;
};

type TextBoundsContextValue = {
  activeId: string | null;
  selectAnchor: (id: string, color: TextBoundsColor, el: HTMLElement) => void;
  toggleAnchor: (id: string, color: TextBoundsColor, el: HTMLElement) => void;
  showFloater: (
    payload: FloaterPayload,
    anchorEl: HTMLElement,
    pointer: { x: number; y: number }
  ) => void;
  moveFloater: (id: string, x: number, y: number) => void;
  hideFloater: (id: string) => void;
};

const TextBoundsContext = createContext<TextBoundsContextValue | null>(null);
const emptySubscribe = () => () => {};

export type TextBoundsProps = {
  children: React.ReactNode;
  className?: string;
  /** Play a subtle Web Audio tick when hovering items that have a floating card. */
  sound?: boolean;
  /** Show the live W × H pixel dimension pill beneath the selection frame. */
  showSize?: boolean;
};

export function TextBounds({
  children,
  className,
  sound = true,
  showSize = true,
}: TextBoundsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const [box, setBox] = useState<SelectionBoxState | null>(null);
  const activeBoxElRef = useRef<{
    id: string;
    color: TextBoundsColor;
    el: HTMLElement;
  } | null>(null);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // Portal floater state with velocity-driven pendulum wiggle
  const [floater, setFloater] = useState<FloaterPayload | null>(null);
  const activeFloaterIdRef = useRef<string | null>(null);
  const anchorElRef = useRef<HTMLElement | null>(null);
  const floaterNodeRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const floaterSizeRef = useRef({ w: 0, h: 0 });
  const placementRef = useRef<TextBoundsCardPlacement>("below");
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldJumpRef = useRef(true);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const springX = useSpring(rawX, { stiffness: 420, damping: 34, mass: 0.7 });
  const springY = useSpring(rawY, { stiffness: 420, damping: 34, mass: 0.7 });
  const velocityX = useVelocity(springX);
  const targetRotate = useTransform(velocityX, [-1600, 0, 1600], [-10, 0, 10], {
    clamp: true,
  });
  const smoothRotate = useSpring(targetRotate, {
    stiffness: 260,
    damping: 11,
    mass: 0.6,
  });
  const rotate = useTransform(smoothRotate, (v) =>
    prefersReduced ? 0 : -(0.8 * v)
  );
  const transformOrigin = useMotionValue("50% 0%");

  useEffect(() => {
    if (sound) bindHoverAudioUnlock();
  }, [sound]);

  const positionFloater = useCallback(() => {
    const anchorEl = anchorElRef.current;
    if (!anchorEl) return;
    const { w, h } = floaterSizeRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const { x: pointerX } = pointerRef.current;
    const rect = anchorEl.getBoundingClientRect();

    const nextX = Math.max(10, Math.min(pointerX - w / 2, vw - w - 10));
    const aboveY = rect.top - 16 - h;
    const belowY = rect.bottom + 24;
    const placeAbove =
      placementRef.current === "above" ? aboveY >= 10 : belowY + h > vh - 10;
    const rawNextY = placeAbove ? aboveY : belowY;
    const nextY = Math.max(10, Math.min(rawNextY, Math.max(10, vh - h - 10)));

    transformOrigin.set(placeAbove ? "50% 100%" : "50% 0%");
    rawX.set(nextX);
    rawY.set(nextY);

    if (shouldJumpRef.current || prefersReduced) {
      springX.jump(nextX);
      springY.jump(nextY);
      shouldJumpRef.current = false;
    }
  }, [prefersReduced, rawX, rawY, springX, springY, transformOrigin]);

  useLayoutEffect(() => {
    const node = floaterNodeRef.current;
    if (!node || !floater) return;
    const updateSize = () => {
      floaterSizeRef.current = {
        w: node.offsetWidth,
        h: node.offsetHeight,
      };
      positionFloater();
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(node);
    return () => ro.disconnect();
  }, [floater, positionFloater]);

  const dismissAll = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    activeBoxElRef.current = null;
    setBox(null);
    if (activeFloaterIdRef.current) {
      activeFloaterIdRef.current = null;
      anchorElRef.current = null;
      setFloater(null);
    }
  }, []);

  useEffect(() => {
    const dismissFloater = () => {
      if (activeFloaterIdRef.current) {
        activeFloaterIdRef.current = null;
        anchorElRef.current = null;
        setFloater(null);
      }
    };
    window.addEventListener("scroll", dismissFloater, { passive: true });
    window.addEventListener("blur", dismissAll);
    return () => {
      window.removeEventListener("scroll", dismissFloater);
      window.removeEventListener("blur", dismissAll);
    };
  }, [dismissAll]);

  // Dismiss on outside tap (touchscreens don't reliably fire pointerleave)
  useEffect(() => {
    if (!box && !floater) return;
    const onPointerDownDoc = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      dismissAll();
    };
    document.addEventListener("pointerdown", onPointerDownDoc, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDownDoc, true);
    };
  }, [box, floater, dismissAll]);

  const showFloater = useCallback(
    (
      payload: FloaterPayload,
      anchorEl: HTMLElement,
      pointer: { x: number; y: number }
    ) => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (sound && activeFloaterIdRef.current !== payload.id) {
        playHoverTick();
      }
      if (!activeFloaterIdRef.current) {
        shouldJumpRef.current = true;
      }
      activeFloaterIdRef.current = payload.id;
      anchorElRef.current = anchorEl;
      placementRef.current = payload.placement;
      pointerRef.current = pointer;
      setFloater(payload);
    },
    [sound]
  );

  const moveFloater = useCallback(
    (id: string, x: number, y: number) => {
      if (activeFloaterIdRef.current !== id) return;
      pointerRef.current = { x, y };
      positionFloater();
    },
    [positionFloater]
  );

  const hideFloater = useCallback((id: string) => {
    if (activeFloaterIdRef.current !== id) return;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      activeFloaterIdRef.current = null;
      anchorElRef.current = null;
      setFloater(null);
    }, 70);
  }, []);

  const measureAnchor = useCallback(
    (
      id: string,
      color: TextBoundsColor,
      el: HTMLElement
    ): SelectionBoxState | null => {
      const container = containerRef.current;
      if (!container) return null;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      return {
        id,
        color,
        left: eRect.left - cRect.left,
        top: eRect.top - cRect.top,
        width: eRect.width,
        height: eRect.height,
      };
    },
    []
  );

  const selectAnchor = useCallback(
    (id: string, color: TextBoundsColor, el: HTMLElement) => {
      activeBoxElRef.current = { id, color, el };
      const next = measureAnchor(id, color, el);
      if (next) setBox(next);
    },
    [measureAnchor]
  );

  const toggleAnchor = useCallback(
    (id: string, color: TextBoundsColor, el: HTMLElement) => {
      setBox((prev) => {
        if (prev?.id === id) {
          activeBoxElRef.current = null;
          return null;
        }
        activeBoxElRef.current = { id, color, el };
        return measureAnchor(id, color, el);
      });
    },
    [measureAnchor]
  );

  // Re-measure active frame & floater on viewport resize / orientation change
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const syncLayout = () => {
      const active = activeBoxElRef.current;
      if (active) {
        const next = measureAnchor(active.id, active.color, active.el);
        if (next) setBox(next);
      }
      if (activeFloaterIdRef.current) {
        positionFloater();
      }
    };
    const ro = new ResizeObserver(syncLayout);
    ro.observe(container);
    window.addEventListener("resize", syncLayout, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncLayout);
    };
  }, [measureAnchor, positionFloater]);

  const palette = box ? FRAME_COLORS[box.color] : null;

  return (
    <TextBoundsContext.Provider
      value={{
        activeId: box?.id ?? null,
        selectAnchor,
        toggleAnchor,
        showFloater,
        moveFloater,
        hideFloater,
      }}
    >
      <div
        ref={containerRef}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") {
            activeBoxElRef.current = null;
            setBox(null);
          }
        }}
        className={cn("relative", className)}
      >
        <AnimatePresence>
          {box && palette && (
            <motion.div
              key="text-bounds-frame"
              aria-hidden="true"
              initial={{
                opacity: 0,
                left: box.left,
                top: box.top,
                width: box.width,
                height: 0,
              }}
              animate={{
                opacity: 1,
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
              }}
              exit={{
                opacity: 0,
                height: 0,
              }}
              transition={{
                type: "spring",
                stiffness: 460,
                damping: 32,
                mass: 0.72,
              }}
              className={cn(
                "pointer-events-none absolute z-30 border transition-colors duration-200",
                palette.border,
                palette.bg
              )}
            >
              <span
                className={cn(
                  "absolute -top-[3px] -left-[3px] size-[5px] border bg-background transition-colors duration-200",
                  palette.border
                )}
              />
              <span
                className={cn(
                  "absolute -top-[3px] -right-[3px] size-[5px] border bg-background transition-colors duration-200",
                  palette.border
                )}
              />
              <span
                className={cn(
                  "absolute -bottom-[3px] -left-[3px] size-[5px] border bg-background transition-colors duration-200",
                  palette.border
                )}
              />
              <span
                className={cn(
                  "absolute -right-[3px] -bottom-[3px] size-[5px] border bg-background transition-colors duration-200",
                  palette.border
                )}
              />

              {showSize && (
                <motion.span
                  initial={{ opacity: 0, y: -3, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -2, scale: 0.92 }}
                  transition={{ duration: 0.14 }}
                  className={cn(
                    "absolute top-full left-1/2 mt-1 inline-flex -translate-x-1/2 items-center rounded-[3px] px-1.5 py-[2px] font-mono text-[10px] leading-none font-medium whitespace-nowrap shadow-xs transition-colors duration-200",
                    palette.badge
                  )}
                >
                  <RollingNumber value={box.width} />
                  <span className="mx-1">×</span>
                  <RollingNumber value={box.height} />
                </motion.span>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {children}
      </div>

      {mounted &&
        createPortal(
          <motion.div
            aria-hidden="true"
            className="pointer-events-none fixed top-0 left-0 z-50"
            style={{
              x: springX,
              y: springY,
              rotate,
              transformOrigin,
            }}
          >
            <AnimatePresence>
              {floater && (
                <motion.div
                  key="text-bounds-floater"
                  ref={floaterNodeRef}
                  initial={
                    prefersReduced
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.9, filter: "blur(6px)" }
                  }
                  animate={
                    prefersReduced
                      ? { opacity: 1 }
                      : { opacity: 1, scale: 1, filter: "blur(0px)" }
                  }
                  exit={
                    prefersReduced
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.94, filter: "blur(4px)" }
                  }
                  transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                  style={{ transformOrigin: "inherit" }}
                  className="relative w-max max-w-[calc(100vw-20px)]"
                >
                  <AnimatePresence initial={false} mode="popLayout">
                    <motion.div
                      key={floater.id}
                      initial={
                        prefersReduced
                          ? { opacity: 0 }
                          : { opacity: 0, filter: "blur(4px)", scale: 0.97 }
                      }
                      animate={
                        prefersReduced
                          ? { opacity: 1 }
                          : { opacity: 1, filter: "blur(0px)", scale: 1 }
                      }
                      exit={
                        prefersReduced
                          ? { opacity: 0 }
                          : { opacity: 0, filter: "blur(4px)", scale: 0.97 }
                      }
                      transition={{ duration: 0.16, ease: "easeOut" }}
                    >
                      {floater.content}
                    </motion.div>
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>,
          document.body
        )}
    </TextBoundsContext.Provider>
  );
}

export type TextBoundsItemProps = {
  id?: string;
  color?: TextBoundsColor;
  href?: string;
  card?: React.ReactNode;
  cardPlacement?: TextBoundsCardPlacement;
  className?: string;
  children: React.ReactNode;
};

export function TextBoundsItem({
  id: explicitId,
  color = "blue",
  href,
  card,
  cardPlacement = "below",
  className,
  children,
}: TextBoundsItemProps) {
  const autoId = useId();
  const id = explicitId ?? autoId;
  const ctx = useContext(TextBoundsContext);
  const ref = useRef<HTMLElement | null>(null);

  const isSelected = ctx?.activeId === id;
  const palette = FRAME_COLORS[color];

  const lastPointerTypeRef = useRef<string>("mouse");

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      lastPointerTypeRef.current = e.pointerType;
    },
    []
  );

  const handlePointerEnter = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse" || !ref.current || !ctx) return;
      ctx.selectAnchor(id, color, ref.current);
      if (card) {
        ctx.showFloater(
          { id, placement: cardPlacement, content: card },
          ref.current,
          { x: e.clientX, y: e.clientY }
        );
      }
    },
    [card, cardPlacement, color, ctx, id]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse" || !card || !ctx || !ref.current) return;
      ctx.moveFloater(id, e.clientX, e.clientY);
    },
    [card, ctx, id]
  );

  const handlePointerLeave = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse") return;
      if (card && ctx) {
        ctx.hideFloater(id);
      }
    },
    [card, ctx, id]
  );

  const handleFocus = useCallback(() => {
    if (!ref.current || !ctx) return;
    ctx.selectAnchor(id, color, ref.current);
    if (card) {
      const rect = ref.current.getBoundingClientRect();
      ctx.showFloater(
        { id, placement: cardPlacement, content: card },
        ref.current,
        { x: rect.left + rect.width / 2, y: rect.top }
      );
    }
  }, [card, cardPlacement, color, ctx, id]);

  const handleBlur = useCallback(() => {
    if (card && ctx) {
      ctx.hideFloater(id);
    }
  }, [card, ctx, id]);

  const sharedClassName = cn(
    "relative inline-block cursor-pointer rounded-[2px] px-[3px] font-medium transition-all duration-150 outline-none",
    isSelected
      ? cn(palette.textGlow, "[text-shadow:0_0_0.45px_currentColor]")
      : "text-foreground/90",
    href &&
      "underline decoration-muted-foreground/35 underline-offset-4 hover:decoration-transparent",
    className
  );

  if (href) {
    return (
      <a
        ref={ref as React.RefObject<HTMLAnchorElement>}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={sharedClassName}
        onPointerDown={handlePointerDown}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={(e) => {
          // On touch, first tap previews the card; second tap opens the link
          if (
            lastPointerTypeRef.current !== "mouse" &&
            card &&
            ctx &&
            ref.current &&
            ctx.activeId !== id
          ) {
            e.preventDefault();
            ctx.selectAnchor(id, color, ref.current);
            const rect = ref.current.getBoundingClientRect();
            ctx.showFloater(
              { id, placement: cardPlacement, content: card },
              ref.current,
              { x: rect.left + rect.width / 2, y: rect.top }
            );
          }
        }}
        onFocus={handleFocus}
        onBlur={handleBlur}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      ref={ref as React.RefObject<HTMLButtonElement>}
      type="button"
      onPointerDown={handlePointerDown}
      onClick={() => {
        if (!ref.current || !ctx) return;
        const willOpen = ctx.activeId !== id;
        ctx.toggleAnchor(id, color, ref.current);
        if (card) {
          if (willOpen) {
            const rect = ref.current.getBoundingClientRect();
            ctx.showFloater(
              { id, placement: cardPlacement, content: card },
              ref.current,
              { x: rect.left + rect.width / 2, y: rect.top }
            );
          } else {
            ctx.hideFloater(id);
          }
        }
      }}
      className={cn(sharedClassName, "bg-transparent align-baseline")}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      {children}
    </button>
  );
}

export type TextBoundsFanItem = {
  title: string;
  image: string;
};

export function TextBoundsFan({
  items,
  className,
}: {
  items: readonly TextBoundsFanItem[];
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const count = items.length;

  return (
    <div className={cn("flex items-start px-2 pt-1 pb-2", className)}>
      {items.map((item, index) => {
        const mid = (count - 1) / 2;
        const spread = count > 1 ? (index - mid) / mid : 0;
        const rotate = spread * 7;
        const offsetY = Math.abs(spread) * 3.5;

        return (
          <motion.div
            key={item.title}
            initial={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: 18, rotate: 0, scale: 0.84 }
            }
            animate={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 1, y: offsetY, rotate, scale: 1 }
            }
            transition={{
              type: "spring",
              stiffness: 420,
              damping: 22,
              delay: index * 0.045,
            }}
            style={{ zIndex: (index + 1) * 10 }}
            className={cn(
              "relative aspect-[2/3] w-[64px] shrink-0 overflow-hidden rounded-xl border border-white/15 bg-zinc-900 shadow-2xl ring-1 ring-black/25 sm:w-[90px]",
              index > 0 && "-ml-3.5 sm:-ml-5"
            )}
          >
            <img
              src={item.image}
              alt={item.title}
              className="size-full object-cover"
              loading="eager"
            />
          </motion.div>
        );
      })}
    </div>
  );
}
