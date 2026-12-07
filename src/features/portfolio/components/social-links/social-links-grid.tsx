"use client";

import {
  animate,
  AnimatePresence,
  type AnimationPlaybackControls,
  motion,
  useIsPresent,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import type React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import type { Activity } from "@/components/ui-lib/contribution-graph";
import type { SocialProfiles } from "@/features/portfolio/data/social-profiles";
import type { SocialLink } from "@/features/portfolio/types/social-links";
import { cn } from "@/lib/utils";

import { SocialHoverCardContent } from "./social-hover-cards";
import { SocialLinkItem } from "./social-link-item";
import { useDiscordPresence } from "./use-discord-presence";

const EMIL_OUT = [0.23, 1, 0.32, 1] as const;
const MORPH_TRANSITION = { duration: 0.3, ease: EMIL_OUT } as const;

type SlideMeta = {
  dx: number;
  dy: number;
  reduced: boolean;
};

type HoverState = {
  open: boolean;
  activeIndex: number;
  dx: number;
  dy: number;
  renderId: number;
};

const cardSlideVariants = {
  enter: ({ dx, dy, reduced }: SlideMeta) =>
    reduced
      ? { x: 0, y: 0, opacity: 0, filter: "blur(0px)" }
      : { x: dx * 160, y: dy * 56, opacity: 0, filter: "blur(3px)" },
  center: ({ reduced }: SlideMeta) => ({
    x: 0,
    y: 0,
    opacity: 1,
    filter: "blur(0px)",
    transition: reduced
      ? { duration: 0.12 }
      : { duration: 0.3, ease: EMIL_OUT },
  }),
  exit: ({ dx, dy, reduced }: SlideMeta) =>
    reduced
      ? { opacity: 0, transition: { duration: 0.12 } }
      : {
          x: -dx * 160,
          y: -dy * 56,
          opacity: 0,
          filter: "blur(3px)",
          transition: { duration: 0.3, ease: EMIL_OUT },
        },
};

function PreviewCardSlot({
  children,
  slideMeta,
  onMeasure,
}: {
  children: React.ReactNode;
  slideMeta: SlideMeta;
  onMeasure: (width: number, height: number) => void;
}) {
  const isPresent = useIsPresent();
  const slotRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = slotRef.current;
    if (!isPresent || !el) return;

    const measure = () => {
      onMeasure(el.offsetWidth, el.offsetHeight);
    };
    measure();

    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isPresent, onMeasure]);

  return (
    <motion.div
      ref={slotRef}
      custom={slideMeta}
      variants={cardSlideVariants}
      initial="enter"
      animate="center"
      exit="exit"
      className="absolute bottom-0 left-0 w-max"
    >
      {children}
    </motion.div>
  );
}

export function SocialLinksGrid({
  links,
  contributions,
  profiles,
}: {
  links: SocialLink[];
  contributions: Promise<Activity[]>;
  profiles: Promise<SocialProfiles>;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const discordPresence = useDiscordPresence();

  const [hoverState, setHoverState] = useState<HoverState>({
    open: false,
    activeIndex: 0,
    dx: 0,
    dy: 0,
    renderId: 0,
  });

  const gridRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const isPopoverMountedRef = useRef(false);
  const snapNextMeasureRef = useRef(false);
  const prevIndexRef = useRef<number | null>(null);
  const activeIndexRef = useRef(0);
  const renderIdRef = useRef(0);
  const animControlsRef = useRef<AnimationPlaybackControls[]>([]);

  const mvLeft = useMotionValue(0);
  const mvBottom = useMotionValue(0);
  const mvWidth = useMotionValue(288);
  const mvHeight = useMotionValue(176);

  const stopMorphAnimations = useCallback(() => {
    for (const control of animControlsRef.current) {
      control.stop();
    }
    animControlsRef.current = [];
  }, []);

  useEffect(() => stopMorphAnimations, [stopMorphAnimations]);

  const handleCardMeasure = useCallback(
    (targetWidth: number, targetHeight: number) => {
      const gridEl = gridRef.current;
      const cardEl = itemRefs.current[activeIndexRef.current];
      if (!gridEl || !cardEl) return;

      const cardCenterX = cardEl.offsetLeft + cardEl.offsetWidth / 2;
      const maxLeft = Math.max(0, gridEl.offsetWidth - targetWidth);
      const targetLeft = Math.min(
        Math.max(0, cardCenterX - targetWidth / 2),
        maxLeft
      );
      // Flush with hovered card's top edge so the 10px bottom bridge connects seamlessly
      const targetBottom = gridEl.offsetHeight - cardEl.offsetTop;

      stopMorphAnimations();

      if (snapNextMeasureRef.current || prefersReducedMotion) {
        snapNextMeasureRef.current = false;
        mvLeft.jump(targetLeft);
        mvBottom.jump(targetBottom);
        mvWidth.jump(targetWidth);
        mvHeight.jump(targetHeight);
        return;
      }

      animControlsRef.current = [
        animate(mvLeft, targetLeft, MORPH_TRANSITION),
        animate(mvBottom, targetBottom, MORPH_TRANSITION),
        animate(mvWidth, targetWidth, MORPH_TRANSITION),
        animate(mvHeight, targetHeight, MORPH_TRANSITION),
      ];
    },
    [
      mvBottom,
      mvHeight,
      mvLeft,
      mvWidth,
      prefersReducedMotion,
      stopMorphAnimations,
    ]
  );

  const handlePointerEnter = useCallback(
    (index: number, event: React.PointerEvent<HTMLAnchorElement>) => {
      if (event.pointerType !== "mouse") return;
      if (
        typeof window !== "undefined" &&
        !window.matchMedia("(min-width: 640px)").matches
      ) {
        return;
      }

      const isOpeningFresh = !isPopoverMountedRef.current;
      isPopoverMountedRef.current = true;
      if (isOpeningFresh) {
        snapNextMeasureRef.current = true;
      }

      const prevIndex = prevIndexRef.current;
      let dx = 0;
      let dy = 0;
      if (!isOpeningFresh && prevIndex !== null && prevIndex !== index) {
        dx = (index % 2) - (prevIndex % 2);
        dy = Math.floor(index / 2) - Math.floor(prevIndex / 2);
      }

      if (isOpeningFresh || prevIndex !== index) {
        renderIdRef.current += 1;
      }

      prevIndexRef.current = index;
      activeIndexRef.current = index;

      setHoverState({
        open: true,
        activeIndex: index,
        dx,
        dy,
        renderId: renderIdRef.current,
      });
    },
    []
  );

  useEffect(() => {
    const gridEl = gridRef.current;
    if (!gridEl) return;

    const onLeave = () => {
      setHoverState((prev) => (prev.open ? { ...prev, open: false } : prev));
    };

    gridEl.addEventListener("mouseleave", onLeave);
    return () => {
      gridEl.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  const handlePopoverExitComplete = useCallback(() => {
    isPopoverMountedRef.current = false;
    prevIndexRef.current = null;
    stopMorphAnimations();
  }, [stopMorphAnimations]);

  const activeLink = links[hoverState.activeIndex];
  const slideMeta: SlideMeta = {
    dx: hoverState.dx,
    dy: hoverState.dy,
    reduced: prefersReducedMotion,
  };

  return (
    <div ref={gridRef} className="relative">
      <div
        className="pointer-events-none absolute inset-0 -z-1 grid grid-cols-1 gap-4 max-sm:hidden sm:grid-cols-2"
        style={{ "--trace-delay": "220ms" } as React.CSSProperties}
      >
        <div className="entry-divider-y border-r border-edge" />
        <div className="entry-divider-y border-l border-edge" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {links.map((link, index) => (
          <SocialLinkItem
            key={link.href}
            index={index}
            linkRef={(el) => {
              itemRefs.current[index] = el;
            }}
            onPointerEnter={(e) => handlePointerEnter(index, e)}
            {...link}
          />
        ))}
      </div>

      <AnimatePresence onExitComplete={handlePopoverExitComplete}>
        {hoverState.open && activeLink && (
          <motion.div
            style={{
              left: mvLeft,
              bottom: mvBottom,
            }}
            className="pointer-events-auto absolute z-40 hidden flex-col sm:flex"
          >
            <motion.div
              data-slot="social-hover-card"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96 }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1, transition: { duration: 0.12 } }
                  : {
                      opacity: 1,
                      scale: 1,
                      transition: { duration: 0.16, ease: EMIL_OUT },
                    }
              }
              exit={
                prefersReducedMotion
                  ? { opacity: 0, transition: { duration: 0.12 } }
                  : {
                      opacity: 0,
                      scale: 0.97,
                      transition: { duration: 0.15, ease: EMIL_OUT },
                    }
              }
              style={{
                width: mvWidth,
                height: mvHeight,
                transformOrigin: "bottom center",
              }}
              className={cn(
                "relative flex items-end overflow-hidden rounded-2xl",
                "bg-popover/85 backdrop-blur-2xl backdrop-saturate-150 dark:bg-zinc-900/85",
                "shadow-2xl ring-1 ring-foreground/10 dark:shadow-2xl/50 dark:ring-foreground/15"
              )}
            >
              <AnimatePresence custom={slideMeta} initial={false}>
                <PreviewCardSlot
                  key={hoverState.renderId}
                  slideMeta={slideMeta}
                  onMeasure={handleCardMeasure}
                >
                  <SocialHoverCardContent
                    link={activeLink}
                    contributions={contributions}
                    profiles={profiles}
                    discordPresence={discordPresence}
                  />
                </PreviewCardSlot>
              </AnimatePresence>
            </motion.div>

            {/* Pointer bridge across the 10px gap to keep hover alive toward CTA buttons */}
            <div aria-hidden="true" className="h-2.5 w-full shrink-0" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
