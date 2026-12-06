export const HALFTONE_OPEN_EVENT = "jd:open-halftone-gallery";
export const HALFTONE_CLOSE_EVENT = "jd:close-halftone-gallery";
export const HALFTONE_PENDING_KEY = "jd:open-halftone-once";

export type HalftoneTriggerMethod =
  | "gesture"
  | "command"
  | "context"
  | "keyboard";

export function requestOpenHalftoneGallery(
  method: HalftoneTriggerMethod,
  navigateHome?: () => void
) {
  const pathname = window.location.pathname;
  const isHome = pathname === "/" || pathname === "/index";

  if (!isHome && navigateHome) {
    try {
      window.sessionStorage.setItem(HALFTONE_PENDING_KEY, method);
    } catch {
      // ignore storage failures
    }
    navigateHome();
    return;
  }

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  window.dispatchEvent(
    new CustomEvent<{ method: HalftoneTriggerMethod }>(HALFTONE_OPEN_EVENT, {
      detail: { method },
    })
  );
}

export function requestCloseHalftoneGallery() {
  window.dispatchEvent(new CustomEvent(HALFTONE_CLOSE_EVENT));
}
