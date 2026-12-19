"use client";

import {
  CameraIcon,
  ImageIcon,
  MailIcon,
  Music2Icon,
  PlusIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";
import {
  type FuseSubscribable,
  LiquidGlassGroup,
} from "@/registry/liquid-glass-group/liquid-glass-group";
import { useLiquidGlassGroup } from "@/registry/liquid-glass-lib/cluster-context";
import { clamp, smoothstep } from "@/registry/liquid-glass-lib/cluster-sdf";

type SpringState = { x: number; v: number };

// Exact damped spring solver matching rust-glass SplitButton
function stepSpring(
  s: SpringState,
  target: number,
  response: number,
  damping: number,
  dt: number
): boolean {
  const w = (Math.PI * 2) / Math.max(0.01, response);
  const z = clamp(damping, 0.05, 1);
  const x0 = s.x - target;
  const v0 = s.v;
  let x = 0;
  let v = 0;
  let reach = 0;

  if (z > 0.999) {
    const c = v0 + w * x0;
    const e = Math.exp(-w * dt);
    x = (x0 + c * dt) * e;
    v = (v0 - w * c * dt) * e;
    reach = Math.abs(x) + Math.abs(v + w * x) / (Math.E * w);
  } else {
    const wd = w * Math.sqrt(1 - z * z);
    const e = Math.exp(-z * w * dt);
    const sin = Math.sin(wd * dt);
    const cos = Math.cos(wd * dt);
    const b = (v0 + z * w * x0) / wd;
    x = e * (x0 * cos + b * sin);
    v = e * (v0 * cos - (z * w * b + wd * x0) * sin);
    reach = Math.hypot(x, (v + z * w * x) / wd);
  }

  s.x = target + x;
  s.v = v;
  if (reach < 0.002) {
    s.x = target;
    s.v = 0;
    return false;
  }
  return true;
}

const ITEMS = [
  {
    label: "Camera",
    className: "bg-amber-400/85 text-white",
    icon: CameraIcon,
  },
  {
    label: "Photos",
    className: "bg-emerald-500/85 text-white",
    icon: ImageIcon,
  },
  { label: "Music", className: "bg-rose-500/85 text-white", icon: Music2Icon },
  { label: "Mail", className: "bg-sky-500/85 text-white", icon: MailIcon },
] as const;

const DROP_SIZE = 48;
const DROP_GAP = 12;

type FuseController = FuseSubscribable & { set: (v: number) => void };

function createFuseController(): FuseController {
  let value = 0;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    on: (_event, listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (next: number) => {
      if (Math.abs(next - value) < 1e-4) return;
      value = next;
      for (const fn of listeners) fn();
    },
  };
}

function SplitButtonStage({
  open,
  onToggle,
  onSelect,
  fuseCtrl,
}: {
  open: boolean;
  onToggle: () => void;
  onSelect: (label: string) => void;
  fuseCtrl: FuseController;
}) {
  const groupCtx = useLiquidGlassGroup();
  const plusGlyphRef = useRef<HTMLSpanElement>(null);
  const dropRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const iconWrapRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const springsRef = useRef<SpringState[]>(ITEMS.map(() => ({ x: 0, v: 0 })));
  const rotRef = useRef<SpringState>({ x: 0, v: 0 });
  const rafRef = useRef(0);
  const lastTsRef = useRef(0);
  const openRef = useRef(open);

  const applyFrame = useCallback(() => {
    const springs = springsRef.current;
    let lead = 0;
    let tail = 1;

    for (let i = 0; i < ITEMS.length; i++) {
      const t = springs[i].x;
      const tc = clamp(t, 0, 1);
      if (tc > lead) lead = tc;
      if (tc < tail) tail = tc;

      const x = (DROP_SIZE + DROP_GAP) * (i + 1) * t;
      const scale = 0.5 + 0.5 * tc;
      const el = dropRefs.current[i];
      if (el) {
        el.style.left = `${x.toFixed(2)}px`;
        el.style.transform = `scale(${scale.toFixed(4)})`;
        el.style.opacity =
          t <= 0.01 ? "0" : String(clamp((t - 0.01) / 0.08, 0, 1));
        el.style.pointerEvents = openRef.current && t > 0.35 ? "auto" : "none";
        el.style.setProperty(
          "--glass-tint-scale",
          clamp(t * 0.85, 0, 0.85).toFixed(3)
        );
      }

      const iconWrap = iconWrapRefs.current[i];
      if (iconWrap) {
        const k = clamp((t - 0.42) / 0.45, 0, 1);
        iconWrap.style.opacity = k.toFixed(3);
        iconWrap.style.transform = `scale(${(0.65 + 0.35 * k).toFixed(3)})`;
      }
    }

    if (plusGlyphRef.current) {
      plusGlyphRef.current.style.transform = `rotate(${(rotRef.current.x * 45).toFixed(2)}deg)`;
    }

    const part = smoothstep(0.65, 0.98, tail);
    const fuse = 22 * smoothstep(0, 0.25, lead) * (1 - part);
    fuseCtrl.set(fuse);
    groupCtx?.notifyMove();
  }, [fuseCtrl, groupCtx]);

  useEffect(() => {
    openRef.current = open;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    lastTsRef.current = 0;

    const tick = (now: number) => {
      rafRef.current = 0;
      const dt = lastTsRef.current
        ? Math.min((now - lastTsRef.current) / 1000, 1 / 30)
        : 1 / 60;
      lastTsRef.current = now;

      const target = openRef.current ? 1 : 0;
      let moving = false;
      for (let i = 0; i < ITEMS.length; i++) {
        if (
          stepSpring(springsRef.current[i], target, 0.4 + 0.055 * i, 0.72, dt)
        ) {
          moving = true;
        }
      }
      if (stepSpring(rotRef.current, target, 0.48, 0.68, dt)) {
        moving = true;
      }

      applyFrame();

      if (moving) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        lastTsRef.current = 0;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [open, applyFrame]);

  return (
    <div
      className="relative h-12"
      style={{
        width: DROP_SIZE + (DROP_SIZE + DROP_GAP) * ITEMS.length,
      }}
    >
      <LiquidGlassButton
        size="lg"
        className="!absolute top-0 left-0 !z-[4] w-12 !px-0"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={open ? "Close quick actions" : "Open quick actions"}
      >
        <span
          ref={plusGlyphRef}
          className="inline-flex items-center justify-center will-change-transform"
        >
          <PlusIcon className="size-5" />
        </span>
      </LiquidGlassButton>

      {ITEMS.map((item, idx) => {
        const Icon = item.icon;
        return (
          <LiquidGlassButton
            key={item.label}
            ref={(node) => {
              dropRefs.current[idx] = node as HTMLButtonElement | null;
            }}
            material="tinted"
            size="lg"
            className={`!absolute top-0 left-0 !z-[3] w-12 !px-0 ${item.className}`}
            style={{ opacity: 0, pointerEvents: "none" }}
            tabIndex={open ? 0 : -1}
            aria-label={item.label}
            onClick={() => onSelect(item.label)}
          >
            <span
              ref={(node) => {
                iconWrapRefs.current[idx] = node;
              }}
              className="inline-flex items-center justify-center"
              style={{ opacity: 0 }}
            >
              <Icon className="size-[18px]" />
            </span>
          </LiquidGlassButton>
        );
      })}
    </div>
  );
}

export default function LiquidGlassButtonDemo06() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const fuseCtrl = useMemo(() => createFuseController(), []);

  return (
    <div className="relative flex h-64 w-full flex-col items-center justify-center gap-5 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-45"
        style={{
          backgroundImage:
            "radial-gradient(circle at 24% 38%, rgba(251,146,60,0.38), transparent 42%), radial-gradient(circle at 52% 60%, rgba(52,211,153,0.34), transparent 45%), radial-gradient(circle at 78% 42%, rgba(56,189,248,0.42), transparent 44%)",
        }}
      />

      <LiquidGlassGroup fuse={fuseCtrl} mapHz={60}>
        <SplitButtonStage
          open={open}
          onToggle={() => setOpen((prev) => !prev)}
          onSelect={(label) => {
            setPicked(label);
            setOpen(false);
          }}
          fuseCtrl={fuseCtrl}
        />
      </LiquidGlassGroup>

      <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
        {picked
          ? `Selected ${picked} — press + to split again`
          : "Press + to split into liquid drops, then click again to fuse back"}
      </span>
    </div>
  );
}
