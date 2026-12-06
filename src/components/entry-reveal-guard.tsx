"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export type EntryStageName = "profile" | "details" | "links" | "rest";

declare global {
  interface Window {
    __entryT?: number;
    __entryStarted?: boolean;
  }
}

const completedStages = new Set<EntryStageName>();
const stageListeners = new Map<EntryStageName, Set<() => void>>();
let entryDoneTimer: number | null = null;

function resetEntryCoordinator() {
  completedStages.clear();
  if (entryDoneTimer !== null) {
    window.clearTimeout(entryDoneTimer);
    entryDoneTimer = null;
  }
}

function markStageComplete(stage: EntryStageName) {
  completedStages.add(stage);
  const listeners = stageListeners.get(stage);
  if (listeners) {
    for (const cb of listeners) cb();
  }

  if (stage === "rest" && "entry" in document.documentElement.dataset) {
    if (entryDoneTimer !== null) window.clearTimeout(entryDoneTimer);
    entryDoneTimer = window.setTimeout(() => {
      delete document.documentElement.dataset.entry;
    }, 560);
  }
}

function onStageComplete(stage: EntryStageName, cb: () => void): () => void {
  if (completedStages.has(stage)) {
    cb();
    return () => {};
  }
  let set = stageListeners.get(stage);
  if (!set) {
    set = new Set();
    stageListeners.set(stage, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
  };
}

function waitForContainerImages(
  root: HTMLElement,
  maxWaitMs: number
): Promise<void> {
  const imgs = Array.from(root.querySelectorAll("img")).filter(
    (img) => !img.alt.endsWith("- real photo")
  );
  if (imgs.length === 0) return Promise.resolve();

  const waitOne = (img: HTMLImageElement) =>
    new Promise<void>((resolve) => {
      const finish = () => {
        if (typeof img.decode === "function") {
          img
            .decode()
            .catch(() => {})
            .finally(resolve);
        } else {
          resolve();
        }
      };

      if (img.complete) {
        finish();
        return;
      }

      const onDone = () => {
        img.removeEventListener("load", onDone);
        img.removeEventListener("error", onDone);
        finish();
      };
      img.addEventListener("load", onDone, { once: true });
      img.addEventListener("error", onDone, { once: true });
    });

  return Promise.race([
    Promise.all(imgs.map(waitOne)).then(() => undefined),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, maxWaitMs);
    }),
  ]);
}

interface EntryStageScopeProps {
  stage: EntryStageName;
  waitAfterStage?: EntryStageName;
  minDelayMs?: number;
  staggerMs?: number;
  waitForImages?: boolean;
  maxImageWaitMs?: number;
  children: React.ReactNode;
}

export function EntryStageScope({
  stage,
  waitAfterStage,
  minDelayMs = 0,
  staggerMs = 85,
  waitForImages = false,
  maxImageWaitMs = 750,
  children,
}: EntryStageScopeProps) {
  const scopeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scope = scopeRef.current;
    if (!scope) return;

    if (!("entry" in document.documentElement.dataset)) {
      scope.dataset.stageReady = "true";
      markStageComplete(stage);
      return;
    }

    let cancelled = false;
    let delayTimer = 0;

    const triggerReveal = () => {
      if (cancelled) return;
      scope.dataset.stageReady = "true";
      markStageComplete(stage);
    };

    const startSelf = () => {
      const startT = window.__entryT ?? 0;
      const elapsed = Math.max(0, performance.now() - startT);

      // Avoid blinking out and re-animating if hydration finished after CSS fallback
      if (elapsed >= 1650) {
        scope.dataset.stageReady = "skipped";
        markStageComplete(stage);
        return;
      }

      const floorDelay = Math.max(0, minDelayMs - elapsed);
      const waitDelay = waitAfterStage ? staggerMs : floorDelay;

      const imagePromise = waitForImages
        ? waitForContainerImages(scope, maxImageWaitMs)
        : Promise.resolve();

      const delayPromise = new Promise<void>((resolve) => {
        delayTimer = window.setTimeout(resolve, waitDelay);
      });

      Promise.all([imagePromise, delayPromise]).then(triggerReveal);
    };

    const unsubscribe = waitAfterStage
      ? onStageComplete(waitAfterStage, startSelf)
      : (() => {
          startSelf();
          return () => {};
        })();

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
      unsubscribe();
    };
  }, [
    stage,
    waitAfterStage,
    minDelayMs,
    staggerMs,
    waitForImages,
    maxImageWaitMs,
  ]);

  return (
    <div ref={scopeRef} data-entry-scope="" className="contents">
      {children}
    </div>
  );
}

export function EntryRevealGuard() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname !== "/" && pathname !== "/index") {
      delete document.documentElement.dataset.entry;
      resetEntryCoordinator();
      return;
    }

    if (!("entry" in document.documentElement.dataset)) return;

    // Two-step failsafe: reveal scopes smoothly first, then drop data-entry after fade
    let clearAttrTimer = 0;
    const failsafe = window.setTimeout(() => {
      for (const el of document.querySelectorAll<HTMLElement>(
        "[data-entry-scope]"
      )) {
        el.dataset.stageReady = "true";
      }
      clearAttrTimer = window.setTimeout(() => {
        delete document.documentElement.dataset.entry;
      }, 480);
    }, 3200);

    return () => {
      window.clearTimeout(failsafe);
      window.clearTimeout(clearAttrTimer);
    };
  }, [pathname]);

  return null;
}

export function EntryPathCleanup() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname !== "/" && pathname !== "/index") {
      delete document.documentElement.dataset.entry;
      resetEntryCoordinator();
    }
  }, [pathname]);

  return null;
}
