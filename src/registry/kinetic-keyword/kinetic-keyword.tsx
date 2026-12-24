"use client";

import { cn } from "cn";
import type React from "react";
import { useEffect, useRef, useState } from "react";

type DuotoneIconProps = React.SVGProps<SVGSVGElement>;

export type KineticKeywordAccent =
  | "building"
  | "web"
  | "android"
  | "terminal"
  | "micro"
  | "alive"
  | "opensource";

export type KineticKeywordIconName = KineticKeywordAccent;

export function BuildingDuotoneIcon(props: DuotoneIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 5.75C12 5.458 11.83 5.192 11.565 5.069C11.299 4.946 10.986 4.989 10.764 5.179L7.814 7.691L3.449 11.41C3.237 11.591 3.142 11.875 3.204 12.146L3.945 15.416C4.022 15.758 4.326 16 4.676 16H15.25C16.216 16 17 15.216 17 14.25V5.75C17 5.458 16.83 5.192 16.565 5.069C16.3 4.947 15.987 4.989 15.764 5.179L12 8.378V5.75Z"
        fill="currentColor"
        fillOpacity="0.4"
      />
      <g className="kk-building__tower">
        <path
          d="M3.431 4C2.514 4 1.751 4.71 1.686 5.626L1.079 14.125C1.006 15.139 1.81 16 2.824 16H4.676C5.692 16 6.493 15.138 6.421 14.126L5.814 5.626C5.749 4.709 4.987 4 4.069 4H3.431Z"
          fill="currentColor"
        />
      </g>
      <path
        className="kk-building__smoke"
        pathLength={100}
        d="M3.5 2.5C3.5 2.5 3.955 1.3 6 1.5C8.045 1.7 8.5 0.5 8.5 0.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect
        x="8"
        y="11.25"
        width="2"
        height="1.5"
        rx="0.75"
        fill="currentColor"
      />
      <rect
        x="12"
        y="11.25"
        width="2"
        height="1.5"
        rx="0.75"
        fill="currentColor"
      />
    </svg>
  );
}

export function WebDuotoneIcon(props: DuotoneIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      <g className="kk-web__frame">
        <rect
          x="1.5"
          y="2.5"
          width="15"
          height="13"
          rx="3"
          fill="currentColor"
          fillOpacity="0.35"
        />
        <path
          d="M1.5 5.5C1.5 3.843 2.843 2.5 4.5 2.5H13.5C15.157 2.5 16.5 3.843 16.5 5.5V7H1.5V5.5Z"
          fill="currentColor"
        />
        <circle
          className="kk-web__dot kk-web__dot--1"
          cx="4.25"
          cy="4.75"
          r="0.8"
          fill="var(--background)"
        />
        <circle
          className="kk-web__dot kk-web__dot--2"
          cx="6.75"
          cy="4.75"
          r="0.8"
          fill="var(--background)"
        />
        <circle
          className="kk-web__dot kk-web__dot--3"
          cx="9.25"
          cy="4.75"
          r="0.8"
          fill="var(--background)"
        />
        <rect
          x="4"
          y="9.25"
          width="6.5"
          height="1.5"
          rx="0.75"
          fill="currentColor"
        />
        <rect
          x="4"
          y="12"
          width="4"
          height="1.5"
          rx="0.75"
          fill="currentColor"
          fillOpacity="0.7"
        />
      </g>
    </svg>
  );
}

export function AndroidDuotoneIcon(props: DuotoneIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      <path
        className="kk-android__antenna-l"
        d="M5.75 8.15L4.45 5.85"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        className="kk-android__antenna-r"
        d="M12.25 8.15L13.55 5.85"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M2 13.75A7 7 0 0 1 16 13.75C16 14.3 15.55 14.75 15 14.75H3C2.45 14.75 2 14.3 2 13.75Z"
        fill="currentColor"
        fillOpacity="0.4"
      />
      <circle
        className="kk-android__eye"
        cx="6.25"
        cy="11.35"
        r="0.95"
        fill="currentColor"
      />
      <circle
        className="kk-android__eye"
        cx="11.75"
        cy="11.35"
        r="0.95"
        fill="currentColor"
      />
    </svg>
  );
}

export function TerminalDuotoneIcon(props: DuotoneIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      <rect
        x="1.5"
        y="2.5"
        width="15"
        height="13"
        rx="3"
        fill="currentColor"
        fillOpacity="0.35"
      />
      <path
        className="kk-term__chevron"
        d="M5 6.75L7.75 9.25L5 11.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        className="kk-term__cursor"
        x1="9.75"
        y1="11.75"
        x2="13.25"
        y2="11.75"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MicroInteractionDuotoneIcon(props: DuotoneIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <filter
          id="kk-micro-glow"
          x="-6"
          y="-6"
          width="30"
          height="30"
          filterUnits="userSpaceOnUse"
        >
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
      </defs>
      <path
        className="kk-micro__heart-glow"
        d="M11.993 4.293C11.998 4.2 12 4.107 12 4.012V3.995C12.002 2.08 10.443 0.511 8.521 0.499H8.507C7.667 0.51 6.87 0.819 6.25 1.355C5.63 0.819 4.833 0.51 3.993 0.499H3.979C2.057 0.511 0.498 2.08 0.5 3.995V4.012C0.5 4.106 0.502 4.199 0.507 4.291C0.691 7.993 4.407 10.217 5.566 10.822C5.679 10.881 5.798 10.919 5.92 10.944L4.99 8.92C4.298 7.412 4.913 5.627 6.386 4.865C7.965 4.048 9.906 4.72 10.642 6.339L11.04 7.216C11.565 6.377 11.937 5.401 11.993 4.293Z"
        fill="#ff453a"
        filter="url(#kk-micro-glow)"
      />
      <path
        d="M11.993 4.293C11.998 4.2 12 4.107 12 4.012V3.995C12.002 2.08 10.443 0.511 8.521 0.499H8.507C7.667 0.51 6.87 0.819 6.25 1.355C5.63 0.819 4.833 0.51 3.993 0.499H3.979C2.057 0.511 0.498 2.08 0.5 3.995V4.012C0.5 4.106 0.502 4.199 0.507 4.291C0.691 7.993 4.407 10.217 5.566 10.822C5.679 10.881 5.798 10.919 5.92 10.944L4.99 8.92C4.298 7.412 4.913 5.627 6.386 4.865C7.965 4.048 9.906 4.72 10.642 6.339L11.04 7.216C11.565 6.377 11.937 5.401 11.993 4.293Z"
        fill="currentColor"
        fillOpacity="0.4"
      />
      <path
        className="kk-micro__heart-red"
        d="M11.993 4.293C11.998 4.2 12 4.107 12 4.012V3.995C12.002 2.08 10.443 0.511 8.521 0.499H8.507C7.667 0.51 6.87 0.819 6.25 1.355C5.63 0.819 4.833 0.51 3.993 0.499H3.979C2.057 0.511 0.498 2.08 0.5 3.995V4.012C0.5 4.106 0.502 4.199 0.507 4.291C0.691 7.993 4.407 10.217 5.566 10.822C5.679 10.881 5.798 10.919 5.92 10.944L4.99 8.92C4.298 7.412 4.913 5.627 6.386 4.865C7.965 4.048 9.906 4.72 10.642 6.339L11.04 7.216C11.565 6.377 11.937 5.401 11.993 4.293Z"
        fill="#ff453a"
      />
      <g className="kk-micro__hand">
        <path
          d="M10.506 9.665C12.3 9.198 15.103 9.101 16.092 9.857C16.741 10.352 17.125 11.335 17.236 12.973C17.518 17.127 16.08 17.253 13.445 17.253H10.506C8.542 17.253 7.255 16.361 5.757 15.594C5.06 15.237 4.681 14.424 4.944 13.687C5.212 12.938 6.038 12.552 6.784 12.826L8.769 13.555L6.354 8.294C5.996 7.514 6.314 6.591 7.075 6.197C7.892 5.775 8.896 6.122 9.276 6.959L10.506 9.665Z"
          fill="currentColor"
        />
      </g>
    </svg>
  );
}

export function AliveHeartDuotoneIcon(props: DuotoneIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <filter
          id="kk-heart-glow-filter"
          x="-6"
          y="-6"
          width="30"
          height="30"
          filterUnits="userSpaceOnUse"
        >
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
      </defs>
      <path
        className="kk-heart__glow"
        d="M9 15.6C9 15.6 1.75 11.45 1.75 6.35C1.75 3.95 3.65 2.15 5.95 2.15C7.35 2.15 8.45 2.85 9 3.75C9.55 2.85 10.65 2.15 12.05 2.15C14.35 2.15 16.25 3.95 16.25 6.35C16.25 11.45 9 15.6 9 15.6Z"
        fill="#f21e29"
        filter="url(#kk-heart-glow-filter)"
      />
      <g className="kk-heart__beat">
        <path
          d="M9 15.6C9 15.6 1.75 11.45 1.75 6.35C1.75 3.95 3.65 2.15 5.95 2.15C7.35 2.15 8.45 2.85 9 3.75C9.55 2.85 10.65 2.15 12.05 2.15C14.35 2.15 16.25 3.95 16.25 6.35C16.25 11.45 9 15.6 9 15.6Z"
          fill="currentColor"
          fillOpacity="0.4"
        />
        <path
          d="M9 15.6C9 15.6 1.75 11.45 1.75 6.35C1.75 3.95 3.65 2.15 5.95 2.15C7.35 2.15 8.45 2.85 9 3.75V15.6Z"
          fill="currentColor"
        />
      </g>
    </svg>
  );
}

const OSI_ARC_PATH = "M11 13.96A5.35 5.35 0 1 0 7 13.96";

export function OpenSourceDuotoneIcon(props: DuotoneIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      overflow="visible"
      aria-hidden="true"
      {...props}
    >
      <path
        d={OSI_ARC_PATH}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.32"
        strokeWidth="3.5"
        strokeLinecap="butt"
      />
      <path
        className="kk-osi__arc"
        pathLength={100}
        d={OSI_ARC_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="butt"
      />
    </svg>
  );
}

const PRESET_ICONS: Record<
  KineticKeywordIconName,
  React.ComponentType<DuotoneIconProps>
> = {
  building: BuildingDuotoneIcon,
  web: WebDuotoneIcon,
  android: AndroidDuotoneIcon,
  terminal: TerminalDuotoneIcon,
  micro: MicroInteractionDuotoneIcon,
  alive: AliveHeartDuotoneIcon,
  opensource: OpenSourceDuotoneIcon,
};

export type KineticKeywordProps = {
  accent?: KineticKeywordAccent;
  icon?: KineticKeywordIconName | React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

export function KineticKeyword({
  accent = "building",
  icon = accent,
  className,
  children,
}: KineticKeywordProps) {
  const [active, setActive] = useState(false);
  const elRef = useRef<HTMLButtonElement>(null);
  const lastPointerTypeRef = useRef("mouse");

  // Dismiss touch-toggled animation when tapping elsewhere
  useEffect(() => {
    if (!active) return;
    const onPointerDownDoc = (e: PointerEvent) => {
      if (elRef.current?.contains(e.target as Node | null)) return;
      setActive(false);
    };
    document.addEventListener("pointerdown", onPointerDownDoc, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDownDoc, true);
    };
  }, [active]);

  const IconComp =
    typeof icon === "string" && icon in PRESET_ICONS
      ? PRESET_ICONS[icon as KineticKeywordIconName]
      : null;

  return (
    <button
      ref={elRef}
      type="button"
      data-accent={accent}
      data-active={active ? "true" : undefined}
      onPointerDown={(e) => {
        lastPointerTypeRef.current = e.pointerType;
      }}
      onClick={() => {
        if (lastPointerTypeRef.current !== "mouse") {
          setActive((prev) => !prev);
        }
      }}
      className={cn(
        "kinetic-kw inline-flex cursor-default items-center gap-1 bg-transparent p-0 align-baseline font-semibold outline-none",
        className
      )}
    >
      <span>{children}</span>
      {IconComp ? (
        <span className="inline-flex size-[1.08em] shrink-0 translate-y-[0.06em] items-center justify-center">
          <IconComp />
        </span>
      ) : (
        icon && (
          <span className="inline-flex size-[1.08em] shrink-0 translate-y-[0.06em] items-center justify-center">
            {icon}
          </span>
        )
      )}
    </button>
  );
}
