"use client";

import dynamic from "next/dynamic";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  JYOTIRMOY_MARK_OUTLINE_PATHS,
  JyotirmoyMark,
} from "@/components/jyotirmoy-mark";
import { trackEvent } from "@/lib/events";
import {
  HALFTONE_CLOSE_EVENT,
  HALFTONE_OPEN_EVENT,
  HALFTONE_PENDING_KEY,
  type HalftoneTriggerMethod,
} from "@/lib/halftone-gallery-trigger";
import { cn } from "@/lib/utils";

import { AsciiKoiPond } from "./ascii-koi-pond";

const BrandContextMenu = dynamic(() =>
  import("@/components/brand-context-menu").then((mod) => mod.BrandContextMenu)
);

const HalftoneGallery = dynamic(
  () => import("./halftone-gallery").then((mod) => mod.HalftoneGallery),
  { ssr: false }
);

const MARK_TAP_PADDING_PX = 12;
const DOUBLE_TAP_WINDOW_MS = 350;
const GALLERY_ID = "halftone-gallery-panel";

export function ProfileCover() {
  const [hasActivated, setHasActivated] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  const frameRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const srTriggerRef = useRef<HTMLButtonElement>(null);
  const openerMethodRef = useRef<HalftoneTriggerMethod>("gesture");
  const downRef = useRef<{
    x: number;
    y: number;
    id: number;
    insideMark: boolean;
  } | null>(null);
  const lastTapRef = useRef<{ at: number; x: number; y: number }>({
    at: 0,
    x: 0,
    y: 0,
  });

  const openGallery = useCallback(
    (method: HalftoneTriggerMethod, nextOrigin = { x: 50, y: 50 }) => {
      openerMethodRef.current = method;
      setOrigin(nextOrigin);
      setHasActivated(true);
      setGalleryOpen(true);
      trackEvent({
        name: "open_halftone_gallery",
        properties: { method },
      });
    },
    []
  );

  const closeGallery = useCallback(() => {
    const activeEl = document.activeElement as HTMLElement | null;
    const focusInGallery = Boolean(
      activeEl?.closest('[data-slot="halftone-gallery"]')
    );
    setGalleryOpen(false);
    if (focusInGallery || openerMethodRef.current === "keyboard") {
      window.requestAnimationFrame(() => {
        srTriggerRef.current?.focus({ preventScroll: true });
      });
    }
  }, []);

  useEffect(() => {
    try {
      const pending = window.sessionStorage.getItem(
        HALFTONE_PENDING_KEY
      ) as HalftoneTriggerMethod | null;
      if (pending) {
        const raf = window.requestAnimationFrame(() => {
          window.sessionStorage.removeItem(HALFTONE_PENDING_KEY);
          openGallery(pending);
        });
        return () => window.cancelAnimationFrame(raf);
      }
    } catch {
      // ignore storage failures
    }
  }, [openGallery]);

  useEffect(() => {
    const onOpenEvent = (e: Event) => {
      const custom = e as CustomEvent<{ method?: HalftoneTriggerMethod }>;
      openGallery(custom.detail?.method ?? "command");
    };
    const onCloseEvent = () => {
      closeGallery();
    };

    window.addEventListener(HALFTONE_OPEN_EVENT, onOpenEvent);
    window.addEventListener(HALFTONE_CLOSE_EVENT, onCloseEvent);
    return () => {
      window.removeEventListener(HALFTONE_OPEN_EVENT, onOpenEvent);
      window.removeEventListener(HALFTONE_CLOSE_EVENT, onCloseEvent);
    };
  }, [openGallery, closeGallery]);

  const isPointInMark = (clientX: number, clientY: number) => {
    const rect = markRef.current?.getBoundingClientRect();
    if (!rect) return false;
    return (
      clientX >= rect.left - MARK_TAP_PADDING_PX &&
      clientX <= rect.right + MARK_TAP_PADDING_PX &&
      clientY >= rect.top - MARK_TAP_PADDING_PX &&
      clientY <= rect.bottom + MARK_TAP_PADDING_PX
    );
  };

  const computePercentOrigin = (clientX: number, clientY: number) => {
    const frame = frameRef.current?.getBoundingClientRect();
    if (!frame || frame.width <= 0 || frame.height <= 0) {
      return { x: 50, y: 50 };
    }
    const x = Math.max(
      0,
      Math.min(100, ((clientX - frame.left) / frame.width) * 100)
    );
    const y = Math.max(
      0,
      Math.min(100, ((clientY - frame.top) / frame.height) * 100)
    );
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) {
      lastTapRef.current.at = 0;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest("button")) {
      downRef.current = null;
      return;
    }
    downRef.current = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      insideMark: isPointInMark(e.clientX, e.clientY),
    };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const down = downRef.current;
    downRef.current = null;
    if (!down || down.id !== e.pointerId || !down.insideMark) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved >= 8 || !isPointInMark(e.clientX, e.clientY)) {
      lastTapRef.current.at = 0;
      return;
    }

    const now = performance.now();
    const prev = lastTapRef.current;
    if (
      prev.at > 0 &&
      now - prev.at <= DOUBLE_TAP_WINDOW_MS &&
      Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 32
    ) {
      lastTapRef.current.at = 0;
      if (galleryOpen) {
        closeGallery();
      } else {
        openGallery("gesture", computePercentOrigin(e.clientX, e.clientY));
      }
      return;
    }

    lastTapRef.current = { at: now, x: e.clientX, y: e.clientY };
  };

  const resetTapState = () => {
    downRef.current = null;
    lastTapRef.current.at = 0;
  };

  return (
    <BrandContextMenu>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: gesture surface; keyboard trigger uses the sr-only button */}
      <div
        ref={frameRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={resetTapState}
        onContextMenu={resetTapState}
        className={cn(
          "entry-frame entry-trace relative isolate aspect-2/1 touch-manipulation border-x border-edge select-none sm:aspect-3/1",
          "flex items-center justify-center text-black dark:text-white",
          "screen-line-before screen-line-after before:-top-px after:-bottom-px",
          "bg-black/0.75 dark:bg-white/0.75"
        )}
        style={{ "--trace-delay": "30ms" } as React.CSSProperties}
      >
        <div className="entry-pond absolute inset-0 z-0">
          <AsciiKoiPond paused={galleryOpen} />
        </div>

        {hasActivated && (
          <HalftoneGallery
            id={GALLERY_ID}
            open={galleryOpen}
            origin={origin}
            onClose={closeGallery}
          />
        )}

        <button
          ref={srTriggerRef}
          type="button"
          aria-expanded={galleryOpen}
          aria-controls={GALLERY_ID}
          className="sr-only"
          onClick={() =>
            galleryOpen ? closeGallery() : openGallery("keyboard")
          }
        >
          {galleryOpen
            ? "Close halftone gallery and return to koi pond"
            : "Open Indian halftone backgrounds easter egg"}
        </button>

        <div
          ref={markRef}
          className={cn(
            "pointer-events-none relative z-10 h-14 w-28 transition-all duration-300 motion-reduce:transition-none sm:h-16 sm:w-32",
            galleryOpen &&
              "text-white opacity-55 drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]"
          )}
        >
          <svg
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 512 256"
            className="entry-mark-trace absolute inset-0 size-full text-foreground/75"
          >
            {JYOTIRMOY_MARK_OUTLINE_PATHS.map((d) => (
              <path
                key={d}
                d={d}
                pathLength={1}
                stroke="currentColor"
                strokeWidth={4}
                strokeLinejoin="miter"
                className="entry-mark-path"
              />
            ))}
          </svg>

          <JyotirmoyMark
            id="js-cover-mark"
            className="entry-mark-fill size-full"
          />
        </div>
      </div>
    </BrandContextMenu>
  );
}
