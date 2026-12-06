"use client";

import { useSyncExternalStore } from "react";

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true });
  return () => {
    window.removeEventListener("scroll", callback);
  };
}

function getAffixSnapshot() {
  return window.scrollY >= 8;
}

function getAffixServerSnapshot() {
  return false;
}

export function SiteHeaderWrapper(props: React.ComponentProps<"header">) {
  const affix = useSyncExternalStore(
    subscribeScroll,
    getAffixSnapshot,
    getAffixServerSnapshot
  );

  return <header data-affix={affix} {...props} />;
}
