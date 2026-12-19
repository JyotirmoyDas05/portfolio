"use client";

import { type RefObject, useCallback } from "react";
import { flushSync } from "react-dom";

interface UseThemeTransitionOptions {
  duration?: number;
}

/**
 * Hook that provides a smooth circular view transition for theme switching.
 * The animation expands from the button position with a circular clip-path.
 *
 * @param buttonRef - Ref to the button element from which the animation originates
 * @param options - Configuration options (duration defaults to 400ms)
 * @returns A function that wraps theme changes with the circular transition
 */
export function useThemeTransition(
  buttonRef: RefObject<HTMLElement | null>,
  options: UseThemeTransitionOptions = {}
) {
  const { duration = 400 } = options;

  return useCallback(
    async (applyTheme: () => void) => {
      // Fallback when View Transitions API is unavailable or document is hidden
      if (
        !document.startViewTransition ||
        document.hidden ||
        document.visibilityState !== "visible" ||
        !buttonRef.current ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        applyTheme();
        return;
      }

      // Pause all running animations to prevent jank during transition
      const animatingElements = document.querySelectorAll("*");
      const pausedElements: { element: Element; originalState: string }[] = [];

      animatingElements.forEach((el) => {
        const style = getComputedStyle(el);
        if (
          style.animationName !== "none" &&
          style.animationPlayState === "running"
        ) {
          pausedElements.push({
            element: el,
            originalState: (el as HTMLElement).style.animationPlayState,
          });
          (el as HTMLElement).style.animationPlayState = "paused";
        }
      });

      const resumeAnimations = () => {
        pausedElements.forEach(({ element, originalState }) => {
          (element as HTMLElement).style.animationPlayState =
            originalState || "";
        });
      };

      try {
        const transition = document.startViewTransition(() => {
          flushSync(() => {
            applyTheme();
          });
        });

        await transition.ready;

        if (buttonRef.current && !document.hidden) {
          const { top, left, width, height } =
            buttonRef.current.getBoundingClientRect();
          const x = left + width / 2;
          const y = top + height / 2;
          const maxRadius = Math.hypot(
            Math.max(left, window.innerWidth - left),
            Math.max(top, window.innerHeight - top)
          );

          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration,
              easing: "ease-in-out",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        }

        await transition.finished;
      } catch {
        // View transition can abort if document becomes hidden or another transition starts
      } finally {
        resumeAnimations();
      }
    },
    [buttonRef, duration]
  );
}
