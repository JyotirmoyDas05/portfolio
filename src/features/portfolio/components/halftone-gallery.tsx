"use client";

import type React from "react";
import { useEffect, useRef, useState } from "react";

import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

import { HALFTONE_SCENES, type HalftoneScene } from "../data/halftones";

type HalftoneGalleryProps = {
  id?: string;
  open: boolean;
  origin: { x: number; y: number };
  onClose: () => void;
};

const SESSION_SCENE_KEY = "jd:halftone-session-id";
const PROXIMITY_ENTER_PX = 160;
const PROXIMITY_EXIT_PX = 185;

function pickSessionScene(): HalftoneScene {
  try {
    const savedId = window.sessionStorage.getItem(SESSION_SCENE_KEY);
    const matched = savedId
      ? HALFTONE_SCENES.find((item) => item.id === savedId)
      : undefined;
    if (matched) return matched;
  } catch {
    // ignore storage errors
  }

  const chosen =
    HALFTONE_SCENES[Math.floor(Math.random() * HALFTONE_SCENES.length)];
  try {
    window.sessionStorage.setItem(SESSION_SCENE_KEY, chosen.id);
  } catch {
    // ignore storage errors
  }
  return chosen;
}

export function HalftoneGallery({
  id,
  open,
  origin,
  onClose,
}: HalftoneGalleryProps) {
  const [scene] = useState<HalftoneScene>(() => pickSessionScene());
  const [revealed, setRevealed] = useState(false);
  const [tagVisible, setTagVisible] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [useWebpFallback, setUseWebpFallback] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const rootRef = useRef<HTMLElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const touchHideTimerRef = useRef<number>(0);

  const isDesktop = useMediaQuery("(min-width: 640px)");
  const focal = isDesktop ? scene.focalDesktop : scene.focalMobile;

  useEffect(() => {
    if (open) {
      let focusTimer = 0;
      const focusRootIfSettled = () => {
        if (!document.querySelector('[role="dialog"], [role="menu"]')) {
          rootRef.current?.focus({ preventScroll: true });
        }
      };
      const raf = window.requestAnimationFrame(() => {
        setRevealed(true);
        if (document.querySelector('[role="dialog"], [role="menu"]')) {
          focusTimer = window.setTimeout(focusRootIfSettled, 200);
        } else {
          focusRootIfSettled();
        }
      });
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(focusTimer);
      };
    }

    const closeRaf = window.requestAnimationFrame(() => {
      setRevealed(false);
      setTagVisible(false);
    });
    window.clearTimeout(touchHideTimerRef.current);
    return () => {
      window.cancelAnimationFrame(closeRaf);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      window.clearTimeout(touchHideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.repeat) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      e.preventDefault();
      onClose();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const updateProximityTag = (clientX: number, clientY: number) => {
    const tagEl = tagRef.current;
    if (!tagEl) return;
    const rect = tagEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dist = Math.hypot(clientX - cx, clientY - cy);

    setTagVisible((prev) => {
      if (prev) return dist <= PROXIMITY_EXIT_PX;
      return dist <= PROXIMITY_ENTER_PX;
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!open || e.pointerType === "touch") return;
    updateProximityTag(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!open || e.pointerType !== "touch") return;
    window.clearTimeout(touchHideTimerRef.current);
    setTagVisible(true);
    touchHideTimerRef.current = window.setTimeout(() => {
      setTagVisible(false);
    }, 2800);
  };

  const handlePointerLeave = () => {
    setTagVisible(false);
  };

  return (
    <section
      id={id}
      ref={rootRef}
      tabIndex={open ? -1 : undefined}
      aria-label="Indian halftone artwork"
      aria-hidden={!open}
      inert={!open}
      data-slot="halftone-gallery"
      data-open={revealed && open ? "true" : "false"}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      style={
        {
          "--halftone-x": `${origin.x}%`,
          "--halftone-y": `${origin.y}%`,
        } as React.CSSProperties
      }
      className={cn(
        "halftone-gallery-layer absolute inset-0 z-1 overflow-hidden outline-none select-none",
        open ? "pointer-events-auto" : "pointer-events-none"
      )}
    >
      {/* LQIP blur backdrop so the radial bloom never flashes blank */}
      <div
        aria-hidden="true"
        className="absolute inset-0 scale-105 bg-cover bg-no-repeat blur-md transition-opacity duration-300"
        style={{
          backgroundImage: `url("${scene.lqip}")`,
          backgroundPosition: focal,
          opacity: isLoaded ? 0 : 1,
        }}
      />

      {!isFailed ? (
        <picture
          key={`${scene.id}-${retryNonce}-${useWebpFallback ? "webp" : "avif"}`}
          className="block size-full"
        >
          {!useWebpFallback && (
            <source srcSet={scene.avifUrl} type="image/avif" />
          )}
          <img
            src={scene.webpUrl}
            alt={`${scene.title}, ${scene.location} in halftone`}
            decoding="async"
            fetchPriority="high"
            draggable={false}
            style={{ objectPosition: focal }}
            onLoad={() => setIsLoaded(true)}
            onError={() => {
              if (!useWebpFallback) {
                setUseWebpFallback(true);
              } else {
                setIsFailed(true);
              }
            }}
            className={cn(
              "relative size-full object-cover transition-opacity duration-300 motion-reduce:transition-none",
              isLoaded ? "opacity-100" : "opacity-0"
            )}
          />
        </picture>
      ) : (
        <div className="relative flex size-full flex-col items-center justify-center gap-2 bg-zinc-950/75 text-white backdrop-blur-xs">
          <p className="font-mono text-xs">{scene.title}</p>
          <button
            type="button"
            onClick={() => {
              setIsFailed(false);
              setUseWebpFallback(false);
              setIsLoaded(false);
              setRetryNonce((n) => n + 1);
            }}
            className="rounded-full border border-white/25 bg-white/10 px-3 py-1 font-mono text-xs hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
          >
            Retry
          </button>
        </div>
      )}

      {/* Soft radial scrim behind centered JD chop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-2 bg-[radial-gradient(closest-side,rgb(0_0_0/0.34),transparent_58%)]"
      />

      {/* Description tag revealed on hover in proximity (or brief tap on touch) */}
      <div
        ref={tagRef}
        aria-live={open ? "polite" : undefined}
        data-slot="halftone-pill"
        className={cn(
          "pointer-events-none absolute bottom-2.5 left-1/2 z-20 -translate-x-1/2 transition-all duration-200 ease-(--ease-emil-out) motion-reduce:transition-none",
          "flex items-center gap-1.5 rounded-full border border-foreground/15 bg-background/75 px-3 py-1 font-mono text-[11px] whitespace-nowrap text-foreground shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-zinc-900/75",
          open && tagVisible
            ? "translate-y-0 opacity-100"
            : "translate-y-1 opacity-0"
        )}
      >
        <span className="font-medium">{scene.title}</span>
        <span className="text-muted-foreground">· {scene.location}</span>
      </div>
    </section>
  );
}
