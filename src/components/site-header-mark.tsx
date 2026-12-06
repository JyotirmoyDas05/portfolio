"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type React from "react";
import { useEffect, useState } from "react";

import { JyotirmoyMark } from "./jyotirmoy-mark";

function getHeaderBottom(): number {
  const header = document.querySelector<HTMLElement>("[data-header-container]");
  return header ? Math.ceil(header.getBoundingClientRect().bottom) : 56;
}

function JyotirmoyMarkMotion() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const coverMark = document.getElementById("js-cover-mark");
    if (!coverMark) return;

    // Measure the non-animated parent box so entry-mark-fill scale(0.95) never skews it
    const target = coverMark.parentElement ?? coverMark;
    let observer: IntersectionObserver | null = null;
    let rafId = 0;

    const bindObserver = () => {
      observer?.disconnect();
      const headerBottom = getHeaderBottom();

      observer = new IntersectionObserver(
        ([entry]) => {
          const passedHeader =
            !entry.isIntersecting &&
            entry.boundingClientRect.bottom <= headerBottom + 1;
          setVisible(passedHeader);
        },
        {
          rootMargin: `-${headerBottom}px 0px 0px 0px`,
          threshold: 0,
        }
      );

      observer.observe(target);

      const rect = target.getBoundingClientRect();
      setVisible(rect.bottom <= headerBottom + 1);
    };

    bindObserver();

    const resizeObserver = new ResizeObserver(() => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(bindObserver);
    });

    const headerEl = document.querySelector<HTMLElement>(
      "[data-header-container]"
    );
    if (headerEl) resizeObserver.observe(headerEl);
    resizeObserver.observe(document.documentElement);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      resizeObserver.disconnect();
    };
  }, []);

  return (
    <JyotirmoyMark
      data-visible={visible}
      className="translate-y-1 opacity-0 transition-[opacity,translate] duration-150 ease-(--ease-emil-out) data-[visible=true]:translate-y-0 data-[visible=true]:opacity-100 motion-reduce:transition-none"
    />
  );
}

export function SiteHeaderMark() {
  const pathname = usePathname();
  const isHome = ["/", "/index"].includes(pathname);
  return isHome ? <JyotirmoyMarkMotion /> : <JyotirmoyMark />;
}

export function SiteHeaderHomeLink({
  href,
  onClick,
  ...props
}: React.ComponentProps<typeof Link>) {
  const pathname = usePathname();
  const isHome = ["/", "/index"].includes(pathname);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || !isHome) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }

    e.preventDefault();
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  };

  return <Link href={href} onClick={handleClick} {...props} />;
}
