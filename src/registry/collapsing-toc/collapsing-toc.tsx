"use client";

import { cn } from "cn";
import type { CSSProperties, ReactNode, RefObject } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface CollapsingTocItem {
  url: string;
  title: ReactNode;
  depth: number;
}

export interface CollapsingTocProps {
  /** Heading items (compatible with fumadocs-core getTableOfContents) */
  items: CollapsingTocItem[];
  /** Edge placement and dash baseline alignment */
  side?: "left" | "right";
  /** Optional scroll container ref (defaults to window) */
  containerRef?: RefObject<HTMLElement | null>;
  /** Viewport/container top offset (px) for active heading detection */
  scrollOffset?: number;
  /** Additional classes for the nav wrapper */
  className?: string;
}

interface NormalizedEntry {
  id: string;
  title: string;
  level: number;
}

function nodeToString(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) {
    return node.map((n) => nodeToString(n as ReactNode)).join("");
  }
  if (node && typeof node === "object" && "props" in node) {
    const element = node as { props?: { children?: ReactNode } };
    return nodeToString(element.props?.children);
  }
  return "";
}

const EDGE_ZONE_PX = 52;
const MAX_PAN_PX_PER_SEC = 280;
const PAN_ARM_DELAY_MS = 240;

export function CollapsingToc({
  items,
  side = "right",
  containerRef,
  scrollOffset = 104,
  className,
}: CollapsingTocProps) {
  const entries = useMemo<NormalizedEntry[]>(() => {
    if (items.length === 0) return [];
    const minDepth = Math.min(...items.map((item) => item.depth));

    return items.map((item) => ({
      id: item.url.replace(/^#/, ""),
      title: nodeToString(item.title),
      level: Math.min(2, Math.max(0, item.depth - minDepth)),
    }));
  }, [items]);

  const [activeId, setActiveId] = useState(entries[0]?.id ?? "");
  const [fadeMask, setFadeMask] = useState<{ top: boolean; bottom: boolean }>({
    top: false,
    bottom: false,
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<string, HTMLAnchorElement | null>());
  const isHoveredRef = useRef(false);
  const panArmedAtRef = useRef(0);
  const panVelocityRef = useRef(0);
  const panRafRef = useRef(0);

  const updateScrollFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const hasOverflow = el.scrollHeight > el.clientHeight + 2;
    if (!hasOverflow) {
      setFadeMask((prev) =>
        prev.top || prev.bottom ? { top: false, bottom: false } : prev
      );
      return;
    }
    const top = el.scrollTop > 4;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    setFadeMask((prev) =>
      prev.top === top && prev.bottom === bottom ? prev : { top, bottom }
    );
  }, []);

  const stopEdgePan = useCallback(() => {
    panVelocityRef.current = 0;
    if (panRafRef.current) {
      cancelAnimationFrame(panRafRef.current);
      panRafRef.current = 0;
    }
  }, []);

  const startEdgePanLoop = useCallback(() => {
    if (panRafRef.current) return;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(48, now - lastTime) / 1000;
      lastTime = now;

      const el = scrollRef.current;
      const vel = panVelocityRef.current;

      if (!el || !isHoveredRef.current || Math.abs(vel) < 1) {
        panRafRef.current = 0;
        return;
      }

      if (now >= panArmedAtRef.current) {
        const nextTop = el.scrollTop + vel * dt;
        const maxTop = el.scrollHeight - el.clientHeight;
        el.scrollTop = Math.max(0, Math.min(maxTop, nextTop));
        updateScrollFades();
      }

      panRafRef.current = requestAnimationFrame(step);
    };

    panRafRef.current = requestAnimationFrame(step);
  }, [updateScrollFades]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const el = scrollRef.current;
      if (!el || !isHoveredRef.current) return;

      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 2) {
        stopEdgePan();
        return;
      }

      const rect = el.getBoundingClientRect();
      const relY = e.clientY - rect.top;
      const edge = Math.min(EDGE_ZONE_PX, rect.height * 0.18);

      let velocity = 0;
      if (relY < edge && el.scrollTop > 0) {
        const t = Math.max(0, Math.min(1, (edge - relY) / edge));
        velocity = -(t * t) * MAX_PAN_PX_PER_SEC;
      } else if (relY > rect.height - edge && el.scrollTop < maxScroll) {
        const t = Math.max(
          0,
          Math.min(1, (relY - (rect.height - edge)) / edge)
        );
        velocity = t * t * MAX_PAN_PX_PER_SEC;
      }

      panVelocityRef.current = velocity;
      if (Math.abs(velocity) >= 1) {
        startEdgePanLoop();
      } else {
        stopEdgePan();
      }
    },
    [startEdgePanLoop, stopEdgePan]
  );

  useEffect(() => {
    if (entries.length === 0) return;

    const container = containerRef?.current ?? null;

    const update = () => {
      if (container) {
        const maxScroll = container.scrollHeight - container.clientHeight;
        if (maxScroll > 0 && container.scrollTop >= maxScroll - 16) {
          setActiveId(entries[entries.length - 1].id);
          return;
        }

        const containerTop = container.getBoundingClientRect().top;
        let current = entries[0].id;
        for (const entry of entries) {
          const el = container.querySelector<HTMLElement>(
            `[id="${CSS.escape(entry.id)}"]`
          );
          if (
            el &&
            el.getBoundingClientRect().top - containerTop <= scrollOffset
          ) {
            current = entry.id;
          }
        }
        setActiveId(current);
        return;
      }

      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0 && window.scrollY >= docHeight - 24) {
        setActiveId(entries[entries.length - 1].id);
        return;
      }

      let current = entries[0].id;
      for (const entry of entries) {
        const el = document.getElementById(entry.id);
        if (el && el.getBoundingClientRect().top <= scrollOffset) {
          current = entry.id;
        }
      }
      setActiveId(current);
    };

    let rafId = 0;
    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };

    update();
    const target: EventTarget = container ?? window;
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [entries, containerRef, scrollOffset]);

  // Auto-center active item only while collapsed
  useEffect(() => {
    if (isHoveredRef.current) return;
    const container = scrollRef.current;
    const activeEl = itemRefs.current.get(activeId);
    if (!container || !activeEl) return;

    const itemRect = activeEl.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const targetTop =
      container.scrollTop +
      (itemRect.top - containerRect.top) -
      container.clientHeight / 2 +
      itemRect.height / 2;

    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: "smooth",
    });

    const timer = setTimeout(updateScrollFades, 250);
    return () => clearTimeout(timer);
  }, [activeId, updateScrollFades]);

  useEffect(() => {
    const raf = requestAnimationFrame(updateScrollFades);
    window.addEventListener("resize", updateScrollFades);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateScrollFades);
      stopEdgePan();
    };
  }, [updateScrollFades, stopEdgePan]);

  if (entries.length === 0) return null;

  const isScoped = containerRef !== undefined;
  const maskGradient =
    fadeMask.top && fadeMask.bottom
      ? "linear-gradient(to bottom, transparent 0, black 28px, black calc(100% - 28px), transparent 100%)"
      : fadeMask.top
        ? "linear-gradient(to bottom, transparent 0, black 28px, black 100%)"
        : fadeMask.bottom
          ? "linear-gradient(to bottom, black 0, black calc(100% - 28px), transparent 100%)"
          : undefined;

  return (
    <nav
      aria-label="Table of contents"
      data-side={side}
      onMouseEnter={() => {
        isHoveredRef.current = true;
        panArmedAtRef.current = performance.now() + PAN_ARM_DELAY_MS;
        setTimeout(updateScrollFades, 260);
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
        stopEdgePan();
      }}
      onPointerMove={handlePointerMove}
      className={cn(
        "collapsing-toc group/toc z-40",
        isScoped
          ? cn("absolute top-4 w-48", side === "right" ? "right-3" : "left-3")
          : cn(
              "fixed top-36 hidden w-56 xl:block 2xl:w-64",
              side === "right" ? "right-6 2xl:right-8" : "left-6 2xl:left-8"
            ),
        className
      )}
    >
      <div aria-hidden="true" className="collapsing-toc-backdrop" />

      <div
        ref={scrollRef}
        onScroll={updateScrollFades}
        style={
          maskGradient
            ? { maskImage: maskGradient, WebkitMaskImage: maskGradient }
            : undefined
        }
        className={cn(
          "collapsing-toc-scroll py-1",
          isScoped ? "max-h-72" : "max-h-[calc(100vh-12rem)]"
        )}
      >
        <div className="collapsing-toc-list">
          {entries.map((entry, idx) => {
            const isActive = entry.id === activeId;
            const dashWidthClass = isActive
              ? "w-7 bg-foreground"
              : entry.level === 0
                ? "w-4 bg-muted-foreground/50"
                : entry.level === 1
                  ? "w-2.5 bg-muted-foreground/35"
                  : "w-1.5 bg-muted-foreground/25";

            return (
              <a
                key={entry.id}
                ref={(el) => {
                  itemRefs.current.set(entry.id, el);
                }}
                href={`#${entry.id}`}
                data-active={isActive || undefined}
                style={{ "--toc-i": idx } as CSSProperties}
                onClick={(e) => {
                  e.preventDefault();
                  if (e.detail > 0) e.currentTarget.blur();

                  const container = containerRef?.current;
                  if (container) {
                    const targetEl = container.querySelector<HTMLElement>(
                      `[id="${CSS.escape(entry.id)}"]`
                    );
                    if (!targetEl) return;
                    const top =
                      targetEl.getBoundingClientRect().top -
                      container.getBoundingClientRect().top +
                      container.scrollTop -
                      16;
                    container.scrollTo({
                      top: Math.max(0, top),
                      behavior: "smooth",
                    });
                    return;
                  }

                  const el = document.getElementById(entry.id);
                  if (!el) return;
                  el.scrollIntoView({ behavior: "smooth", block: "start" });
                  window.history.replaceState(null, "", `#${entry.id}`);
                }}
                className={cn(
                  "collapsing-toc-row group/entry relative flex items-center rounded-lg px-3",
                  side === "right" && "justify-end",
                  "hover:bg-accent/70"
                )}
              >
                <span
                  className={cn(
                    "collapsing-toc-dash-wrap flex w-7 shrink-0 items-center",
                    side === "right" && "justify-end"
                  )}
                >
                  <span
                    data-dash="true"
                    className={cn(
                      "collapsing-toc-hairline shrink-0 rounded-full transition-[width,background-color] duration-200 ease-out",
                      dashWidthClass
                    )}
                  />
                </span>

                <span
                  style={{
                    left: 12 + entry.level * 12,
                  }}
                  className={cn(
                    "collapsing-toc-label absolute top-1/2 right-3 truncate",
                    entry.level === 2 ? "text-xs" : "text-[0.8125rem]",
                    isActive
                      ? "font-medium text-foreground"
                      : entry.level === 0
                        ? "text-muted-foreground group-hover/entry:text-foreground"
                        : "text-muted-foreground/80 group-hover/entry:text-foreground"
                  )}
                >
                  {entry.title}
                </span>
              </a>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
