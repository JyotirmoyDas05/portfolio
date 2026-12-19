"use client";

import {
  LockOpenIcon,
  Share2Icon,
  SparklesIcon,
  Volume2Icon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";
import { LiquidGlassGroup } from "@/registry/liquid-glass-group/liquid-glass-group";
import { LiquidGlassSlider } from "@/registry/liquid-glass-slider/liquid-glass-slider";

const NUMBER_POP_STYLE_ID = "data-liquid-glass-number-pop";
const NUMBER_POP_CSS = `
.t-digit-group {
  --digit-dur: 520ms;
  --digit-exit-dur: 155ms;
  --digit-enter-delay: 40ms;
  --digit-stagger: 35ms;
  --digit-distance: 0.52em;
  --digit-exit-distance: 0.52em;
  --digit-blur: max(0.08em, 0.171em - 1.5px);
  --digit-lift: 0.125em;
  --digit-start-scale: 0.72;
  --digit-peak: 1.03;
  display: inline-flex;
  align-items: baseline;
}
.t-digit-slot { position: relative; display: inline-block; }
.t-digit-old { position: absolute; inset: 0; text-align: center; pointer-events: none; opacity: 0; }
.t-digit { display: inline-block; white-space: pre; }
.t-digit-group.is-animating .t-digit {
  will-change: transform, opacity, filter;
  animation: t-digit-in var(--digit-dur) linear both;
  animation-delay: calc(var(--digit-stagger) * var(--digit-i, 0) + var(--digit-enter-delay));
}
.t-digit-group.is-animating .t-digit-old {
  animation: t-digit-out var(--digit-exit-dur) linear both;
  animation-delay: calc(var(--digit-stagger) * var(--digit-i, 0));
}
.t-digit-group.is-animating [data-stagger="1"] { --digit-i: 1; }
.t-digit-group.is-animating [data-stagger="2"] { --digit-i: 2; }
.t-digit-group.is-animating .t-digit[data-same] { animation: none; will-change: auto; }
@keyframes t-digit-in {
  0% { transform: translateY(var(--digit-distance)) scale(var(--digit-start-scale)); opacity: 0; filter: blur(var(--digit-blur)); }
  10% { transform: translateY(calc(var(--digit-distance) * 0.755 + var(--digit-lift) * 0.648)) scale(var(--digit-start-scale)); opacity: 0.245; filter: blur(var(--digit-blur)); }
  20% { transform: translateY(calc(var(--digit-distance) * 0.206 + var(--digit-lift) * 0.792)) scale(calc(1 + (var(--digit-start-scale) - 1) * 0.792)); opacity: 0.794; filter: blur(calc(var(--digit-blur) * 0.9)); }
  30% { transform: translateY(calc(var(--digit-lift) * 0.033)) scale(calc(1 + (var(--digit-start-scale) - 1) * 0.033)); opacity: 1; filter: blur(calc(var(--digit-blur) * 0.6)); }
  40% { transform: translateY(calc(var(--digit-lift) * -0.272)) scale(calc(1 + (var(--digit-peak) - 1) * 0.997)); opacity: 1; filter: blur(calc(var(--digit-blur) * 0.3)); }
  50% { transform: translateY(calc(var(--digit-lift) * -0.146)) scale(calc(1 + (var(--digit-peak) - 1) * 0.535)); opacity: 1; filter: blur(0); }
  65% { transform: translateY(calc(var(--digit-lift) * 0.05)) scale(calc(1 + (var(--digit-peak) - 1) * -0.185)); opacity: 1; filter: blur(0); }
  80% { transform: translateY(calc(var(--digit-lift) * 0.016)) scale(calc(1 + (var(--digit-peak) - 1) * -0.057)); opacity: 1; filter: blur(0); }
  100% { transform: translateY(0) scale(1); opacity: 1; filter: blur(0); }
}
@keyframes t-digit-out {
  0% { transform: translateY(0) scale(1); opacity: 1; filter: blur(0); }
  30% { transform: translateY(calc(var(--digit-exit-distance) * -0.112)) scale(calc(1 + (var(--digit-start-scale) - 1) * 0.112)); opacity: 1; filter: blur(calc(var(--digit-blur) * 0.112)); }
  50% { transform: translateY(calc(var(--digit-exit-distance) * -0.5)) scale(calc(1 + (var(--digit-start-scale) - 1) * 0.5)); opacity: 0.833; filter: blur(calc(var(--digit-blur) * 0.5)); }
  70% { transform: translateY(calc(var(--digit-exit-distance) * -0.888)) scale(calc(1 + (var(--digit-start-scale) - 1) * 0.888)); opacity: 0.187; filter: blur(calc(var(--digit-blur) * 0.888)); }
  100% { transform: translateY(calc(var(--digit-exit-distance) * -1)) scale(var(--digit-start-scale)); opacity: 0; filter: blur(var(--digit-blur)); }
}
@keyframes t-digit-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .t-digit-group.is-animating .t-digit { animation: t-digit-fade 150ms ease-out both; animation-delay: 0s; }
  .t-digit-group.is-animating .t-digit[data-same] { animation: none; }
  .t-digit-group .t-digit-old { display: none; }
}
`;

const DIGIT_RE = /\d/;
const SCRUB_MS = 65;

function BlurredFlipNumber({
  value,
  suffix = "",
  className = "",
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const text = `${value}${suffix}`;
  const [pair, setPair] = useState({
    from: text,
    to: text,
    turn: 0,
    at: 0,
    still: true,
  });

  useEffect(() => {
    if (document.querySelector(`style[${NUMBER_POP_STYLE_ID}]`)) return;
    const el = document.createElement("style");
    el.setAttribute(NUMBER_POP_STYLE_ID, "");
    el.textContent = NUMBER_POP_CSS;
    document.head.appendChild(el);
  }, []);

  if (pair.to !== text) {
    const now = typeof performance === "undefined" ? 0 : performance.now();
    setPair({
      from: pair.to,
      to: text,
      turn: pair.turn + 1,
      at: now,
      still: now - pair.at < SCRUB_MS,
    });
  }

  const { from, to } = pair;
  const moving = !pair.still && from !== to;
  let same = 0;
  while (same < from.length && same < to.length && from[same] === to[same]) {
    same++;
  }

  return (
    <span className={className}>
      <span
        key={pair.turn}
        aria-hidden="true"
        className={`t-digit-group${moving ? " is-animating" : ""}`}
      >
        {Array.from(to, (ch, i) => {
          const fromEnd = to.length - 1 - i;
          const slotKey = `d-${fromEnd}`;
          if (!moving || i < same || !DIGIT_RE.test(ch)) {
            return (
              <span key={slotKey} className="t-digit" data-same="">
                {ch}
              </span>
            );
          }
          const old = from[from.length - (to.length - i)];
          return (
            <span
              key={slotKey}
              className="t-digit-slot"
              data-stagger={
                fromEnd === 1 ? "1" : fromEnd === 0 ? "2" : undefined
              }
            >
              {old && DIGIT_RE.test(old) && (
                <span className="t-digit-old">{old}</span>
              )}
              <span className="t-digit">{ch}</span>
            </span>
          );
        })}
      </span>
      <span className="sr-only">{to}</span>
    </span>
  );
}

const STRIPES = Array.from({ length: 18 }, (_, i) => ({
  id: `stripe-${i}`,
  accent: i % 3 === 0,
}));

export default function LiquidGlassButtonDemo05() {
  const [gap, setGap] = useState(3);

  return (
    <div className="relative flex w-full flex-col items-center justify-center gap-6 overflow-hidden py-8">
      {/* Striped backdrop makes convex edge magnification and concave neck pinching visible */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-6 bottom-16 -z-10 flex items-stretch justify-center gap-4 overflow-hidden opacity-45"
        style={{
          maskImage:
            "radial-gradient(ellipse 68% 72% at 50% 48%, black 35%, transparent 90%)",
        }}
      >
        {STRIPES.map((s) => (
          <span
            key={s.id}
            className={
              s.accent
                ? "h-full w-2 rounded-full bg-gradient-to-b from-sky-400/70 via-indigo-400/50 to-rose-400/70"
                : "h-full w-px bg-black/15 dark:bg-white/15"
            }
          />
        ))}
      </div>

      <div className="flex flex-col items-center gap-5">
        <LiquidGlassGroup
          softness={12}
          className="flex items-center"
          style={{ gap: `${gap}px` }}
        >
          <LiquidGlassButton
            size="lg"
            icon={<SparklesIcon className="size-4" />}
            iconPosition="start"
          >
            Generate
          </LiquidGlassButton>
          <LiquidGlassButton
            size="lg"
            icon={<Share2Icon className="size-4" />}
            iconPosition="start"
          >
            Share
          </LiquidGlassButton>
        </LiquidGlassGroup>

        <LiquidGlassGroup
          softness={12}
          className="flex items-center"
          style={{ gap: `${gap}px` }}
        >
          <LiquidGlassButton
            size="md"
            icon={<Volume2Icon className="size-4" />}
            iconPosition="start"
          >
            Sound
          </LiquidGlassButton>
          <LiquidGlassButton
            material="tinted"
            size="md"
            className="bg-sky-500 text-white"
            icon={<LockOpenIcon className="size-4" />}
            iconPosition="start"
          >
            Unlock
          </LiquidGlassButton>
        </LiquidGlassGroup>
      </div>

      <div className="flex items-center gap-3 rounded-full border border-black/10 bg-white/70 px-4 py-1 text-xs font-medium backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/70">
        <span className="text-neutral-500 dark:text-neutral-400">
          Proximity gap
        </span>
        <LiquidGlassSlider
          size="sm"
          value={gap}
          min={-2}
          max={16}
          step={0.5}
          width={140}
          fillColor="#0ea5e9"
          onChange={setGap}
          aria-label="Proximity gap"
        />
        <BlurredFlipNumber
          value={gap}
          suffix="px"
          className="inline-flex w-11 justify-end tabular-nums"
        />
      </div>
    </div>
  );
}
