"use client";

import { cn } from "cn";
import type * as React from "react";
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  type ClusterMemberRegistration,
  LiquidGlassGroupContext,
  type LiquidGlassGroupContextValue,
} from "@/registry/liquid-glass-lib/cluster-context";
import {
  buildClusterMaps,
  clusterBezelMaxDisp,
  type ClusterTintMember,
  parseCssRgba,
  renderContourMaskCanvas,
} from "@/registry/liquid-glass-lib/cluster-map";
import {
  capsulePower,
  clusterGap,
  type ClusterPair,
  type ClusterShape,
  cohesionBridgeK,
  cohesionJoin,
  cohesionSoftness,
  extractClusterContour,
} from "@/registry/liquid-glass-lib/cluster-sdf";
import { useBackdropUrlFilterSupport } from "@/registry/liquid-glass-lib/refraction-filter";
import { captureDomSnapshot } from "@/registry/liquid-glass-webgpu/webgpu-dom-snapshot";
import {
  type AnyGlassSurface,
  ensureGlassRuntime,
  type GlassClusterDrawInput,
  type GlassShapeInput,
  isGlassGpuSupported,
} from "@/registry/liquid-glass-webgpu/webgpu-engine";
import {
  createLightTracker,
  parseCssColorRgba,
  stepLightTracker,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

const MAX_CLUSTERS = 4;
const MAX_PRESS_GLOWS = 4;
const BLEED_PX = 36;
const GROUP_GPU_PAD = 40;
const LAYER_MARGIN = 16;
const VISCOSITY_TAU = 0.068;

type RegisteredMember = ClusterMemberRegistration & {
  restCx: number;
  restCy: number;
  restW: number;
  restH: number;
  radius: number;
};

type SlotDom = {
  root: HTMLDivElement | null;
  shadowSvg: SVGSVGElement | null;
  shadowPath: SVGPathElement | null;
  tintSvg: SVGSVGElement | null;
  backdrop: HTMLDivElement | null;
  contourSvg: SVGSVGElement | null;
  clipPathEl: SVGPathElement | null;
  filterEl: SVGFilterElement | null;
  feImageEl: SVGFEImageElement | null;
  feDispREl: SVGFEDisplacementMapElement | null;
  feDispGBEl: SVGFEDisplacementMapElement | null;
  feSpecImageEl: SVGFEImageElement | null;
  feMaskImageEl: SVGFEImageElement | null;
  clearFillPath: SVGPathElement | null;
  tintImageEl: SVGImageElement | null;
  hairlinePath: SVGPathElement | null;
  glowCircles: (SVGCircleElement | null)[];
};

type SlotState = {
  active: boolean;
  dispCanvas: HTMLCanvasElement | null;
  specCanvas: HTMLCanvasElement | null;
  maskCanvas: HTMLCanvasElement | null;
  tintCanvas: HTMLCanvasElement | null;
  lastMapAt: number;
  lastScale: number;
  lastSignature: string;
  idleTimer: number;
  blobSeq: number;
  currentDispUrl: string | null;
  currentSpecUrl: string | null;
  currentMaskUrl: string | null;
  currentTintUrl: string | null;
  layerX: number;
  layerY: number;
  layerW: number;
  layerH: number;
};

function createEmptySlotDom(): SlotDom {
  return {
    root: null,
    shadowSvg: null,
    shadowPath: null,
    tintSvg: null,
    backdrop: null,
    contourSvg: null,
    clipPathEl: null,
    filterEl: null,
    feImageEl: null,
    feDispREl: null,
    feDispGBEl: null,
    feSpecImageEl: null,
    feMaskImageEl: null,
    clearFillPath: null,
    tintImageEl: null,
    hairlinePath: null,
    glowCircles: Array.from({ length: MAX_PRESS_GLOWS }, () => null),
  };
}

function createEmptySlotState(): SlotState {
  return {
    active: false,
    dispCanvas: null,
    specCanvas: null,
    maskCanvas: null,
    tintCanvas: null,
    lastMapAt: 0,
    lastScale: 0,
    lastSignature: "",
    idleTimer: 0,
    blobSeq: 0,
    currentDispUrl: null,
    currentSpecUrl: null,
    currentMaskUrl: null,
    currentTintUrl: null,
    layerX: 0,
    layerY: 0,
    layerW: 1,
    layerH: 1,
  };
}

function putImageData(
  canvasRef: HTMLCanvasElement | null,
  imageData: ImageData
): HTMLCanvasElement | null {
  const canvas = canvasRef ?? document.createElement("canvas");
  if (canvas.width !== imageData.width) canvas.width = imageData.width;
  if (canvas.height !== imageData.height) canvas.height = imageData.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

export type FuseSubscribable = {
  get: () => number;
  on: (event: "change", listener: () => void) => () => void;
};

export type LiquidGlassGroupProps = {
  children: React.ReactNode;
  /** Enable proximity melting between neighbouring buttons. @default true */
  melt?: boolean;
  /** Proximity distance (px) at which neighbouring buttons begin melting. */
  softness?: number;
  /** Direct smooth-min meniscus bridge radius in px (`rust-glass` `fuse` parity). */
  fuse?: number | FuseSubscribable;
  /** Refraction displacement map update ceiling (Hz) while moving. @default 40 */
  mapHz?: number;
  /** Enable edge refraction via SVG displacement filter (Chromium). @default true */
  refraction?: boolean;
  /** Split R vs GB refraction along bezel rims for optical dispersion. @default true */
  chromatic?: boolean;
  /** Frosted backdrop blur stdDeviation inside merged clusters. @default 0.35 */
  blur?: number;
  /** Specular highlight opacity along the melted rim. @default 0.55 */
  specularOpacity?: number;
  /** Specular rim saturation multiplier. @default 6 */
  specularSaturation?: number;
  /** Refraction intensity multiplier. @default 1 */
  refractionLevel?: number;
  /** Rendering backend: `"auto"` uses WebGPU when available, `"svg"` forces compositor-native SVG/CSS backdrop. @default "auto" */
  renderer?: "auto" | "webgpu" | "svg";
  /** Continuously re-snapshot animated CSS/video backdrops behind the group in WebGPU mode. @default false */
  liveBackdrop?: boolean;
  className?: string;
  style?: React.CSSProperties;
};

const SLOT_KEYS = ["slot-0", "slot-1", "slot-2", "slot-3"] as const;
const GLOW_KEYS = ["g0", "g1", "g2", "g3"] as const;

function readFuseValue(fuse?: number | FuseSubscribable): number | undefined {
  if (fuse === undefined) return undefined;
  return typeof fuse === "number" ? fuse : fuse.get();
}

function setDisplacementScales(
  dom: SlotDom,
  baseScale: number,
  chromatic: boolean
) {
  const rScale = chromatic ? baseScale * 1.12 : baseScale;
  const gbScale = chromatic ? baseScale * 0.92 : baseScale;
  dom.feDispREl?.setAttribute("scale", rScale.toFixed(2));
  dom.feDispGBEl?.setAttribute("scale", gbScale.toFixed(2));
}

export function LiquidGlassGroup({
  children,
  melt = true,
  softness,
  fuse,
  mapHz = 40,
  refraction = true,
  chromatic = true,
  blur = 0.35,
  specularOpacity = 0.55,
  specularSaturation = 6,
  refractionLevel = 1,
  renderer = "auto",
  liveBackdrop = false,
  className,
  style,
}: LiquidGlassGroupProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const canUrlRefract = useBackdropUrlFilterSupport();
  const groupRef = useRef<HTMLDivElement>(null);

  const membersRef = useRef<Map<string, RegisteredMember>>(new Map());
  const pairKRef = useRef<Map<string, number>>(new Map());
  const activePairsRef = useRef<Set<string>>(new Set());
  const [webgpuReady, setWebgpuReady] = useState(false);
  const groupCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const groupSnapRef = useRef<HTMLCanvasElement | null>(null);
  const groupSurfaceRef = useRef<AnyGlassSurface | null>(null);
  const slotDomsRef = useRef<SlotDom[]>(
    Array.from({ length: MAX_CLUSTERS }, createEmptySlotDom)
  );
  const slotStatesRef = useRef<SlotState[]>(
    Array.from({ length: MAX_CLUSTERS }, createEmptySlotState)
  );

  const liveRef = useRef({
    melt,
    softness,
    fuse,
    mapHz,
    refraction,
    chromatic,
    blur,
    specularOpacity,
    specularSaturation,
    refractionLevel,
    renderer,
    liveBackdrop,
    canUrlRefract,
    layoutDirty: true,
    backdropDirty: true,
    dynamicBackdrop: false,
    lastSnapAt: 0,
    cursorX: 0,
    cursorY: 0,
    cursorActive: false,
    lightTracker: createLightTracker(),
    rafId: 0,
    microQueued: false,
    lastTs: 0,
    rollingFrameMs: 16,
    inView: true,
  });
  liveRef.current.melt = melt;
  liveRef.current.softness = softness;
  liveRef.current.fuse = fuse;
  liveRef.current.mapHz = mapHz;
  liveRef.current.refraction = refraction;
  liveRef.current.chromatic = chromatic;
  liveRef.current.blur = blur;
  liveRef.current.specularOpacity = specularOpacity;
  liveRef.current.specularSaturation = specularSaturation;
  liveRef.current.refractionLevel = refractionLevel;
  liveRef.current.renderer = renderer;
  liveRef.current.liveBackdrop = liveBackdrop;
  liveRef.current.canUrlRefract = canUrlRefract;

  const measureRestLayout = useCallback(() => {
    const groupEl = groupRef.current;
    if (!groupEl) return;
    const gRect = groupEl.getBoundingClientRect();
    const originX = gRect.left + groupEl.clientLeft;
    const originY = gRect.top + groupEl.clientTop;
    for (const member of membersRef.current.values()) {
      const mRect = member.el.getBoundingClientRect();
      const mLive = member.readLive();
      member.restW = Math.max(24, member.el.offsetWidth);
      member.restH = Math.max(24, member.el.offsetHeight);
      member.restCx = mRect.left + mRect.width * 0.5 - originX - mLive.tx;
      member.restCy = mRect.top + mRect.height * 0.5 - originY - mLive.ty;
      const cssRadius = parseFloat(
        getComputedStyle(member.el).borderTopLeftRadius
      );
      member.radius = Number.isFinite(cssRadius)
        ? Math.min(cssRadius, member.restW * 0.5, member.restH * 0.5)
        : Math.min(member.restW, member.restH) * 0.5;
    }
    liveRef.current.layoutDirty = false;
  }, []);

  const hideSlot = useCallback((slotIdx: number) => {
    const dom = slotDomsRef.current[slotIdx];
    const st = slotStatesRef.current[slotIdx];
    if (!st.active) return;
    st.active = false;
    st.lastSignature = "";
    if (st.idleTimer) {
      window.clearTimeout(st.idleTimer);
      st.idleTimer = 0;
    }
    if (dom.root) dom.root.style.display = "none";
  }, []);

  const updateSlotMaps = useCallback(
    (
      slotIdx: number,
      shapes: ClusterShape[],
      pairs: ClusterPair[],
      tintMembers: ClusterTintMember[],
      contourPath: string,
      layerW: number,
      layerH: number,
      bezel: number,
      scale: number,
      pressBoost: number,
      syncDataUrl: boolean
    ) => {
      const dom = slotDomsRef.current[slotIdx];
      const st = slotStatesRef.current[slotIdx];
      if (
        !dom.feImageEl ||
        !dom.feSpecImageEl ||
        !dom.feMaskImageEl ||
        !dom.feDispREl ||
        !dom.feDispGBEl ||
        !dom.filterEl
      ) {
        return;
      }

      const isDark = document.documentElement.classList.contains("dark");
      const clearRgba: readonly [number, number, number, number] = isDark
        ? [24, 24, 27, 0.35]
        : [255, 255, 255, 0.35];

      const {
        displacementImageData,
        specularImageData,
        tintImageData,
        maxDisplacement,
      } = buildClusterMaps({
        shapes,
        pairs,
        width: layerW,
        height: layerH,
        scale,
        bezelWidth: bezel,
        glassThickness: 64,
        refractiveIndex: 1.45,
        tintMembers,
        clearRgba,
        isDark,
      });

      st.dispCanvas = putImageData(st.dispCanvas, displacementImageData);
      st.specCanvas = putImageData(st.specCanvas, specularImageData);
      const nextMaskCanvas = renderContourMaskCanvas(
        contourPath,
        layerW,
        layerH,
        Math.max(1, scale),
        st.maskCanvas
      );
      if (nextMaskCanvas) st.maskCanvas = nextMaskCanvas;
      if (tintImageData) {
        st.tintCanvas = putImageData(st.tintCanvas, tintImageData);
      }

      const dispCanvas = st.dispCanvas;
      const specCanvas = st.specCanvas;
      const maskCanvas = st.maskCanvas;
      if (!dispCanvas || !specCanvas || !maskCanvas) return;

      dom.filterEl.setAttribute("width", String(layerW));
      dom.filterEl.setAttribute("height", String(layerH));
      dom.feImageEl.setAttribute("width", String(layerW));
      dom.feImageEl.setAttribute("height", String(layerH));
      dom.feSpecImageEl.setAttribute("width", String(layerW));
      dom.feSpecImageEl.setAttribute("height", String(layerH));
      dom.feMaskImageEl.setAttribute("width", String(layerW));
      dom.feMaskImageEl.setAttribute("height", String(layerH));

      const { refractionLevel: rLevel, chromatic: isChromatic } =
        liveRef.current;
      setDisplacementScales(
        dom,
        maxDisplacement * rLevel * pressBoost,
        isChromatic
      );

      if (dom.tintImageEl && dom.clearFillPath) {
        if (tintImageData && st.tintCanvas) {
          dom.clearFillPath.style.display = "none";
          dom.tintImageEl.style.display = "block";
          dom.tintImageEl.setAttribute("width", String(layerW));
          dom.tintImageEl.setAttribute("height", String(layerH));
        } else {
          dom.clearFillPath.style.display = "block";
          dom.tintImageEl.style.display = "none";
        }
      }

      const useSync =
        syncDataUrl || dispCanvas.width * dispCanvas.height <= 110_000;
      if (useSync) {
        st.blobSeq++;
        dom.feImageEl.setAttribute("href", dispCanvas.toDataURL("image/png"));
        dom.feSpecImageEl.setAttribute(
          "href",
          specCanvas.toDataURL("image/png")
        );
        dom.feMaskImageEl.setAttribute(
          "href",
          maskCanvas.toDataURL("image/png")
        );
        if (tintImageData && st.tintCanvas && dom.tintImageEl) {
          dom.tintImageEl.setAttribute(
            "href",
            st.tintCanvas.toDataURL("image/png")
          );
        }
        return;
      }

      const seq = ++st.blobSeq;
      const tintCanvas = tintImageData ? st.tintCanvas : null;
      void Promise.all([
        canvasToBlob(dispCanvas),
        canvasToBlob(specCanvas),
        canvasToBlob(maskCanvas),
        tintCanvas ? canvasToBlob(tintCanvas) : Promise.resolve(null),
      ]).then(([dispBlob, specBlob, maskBlob, tintBlob]) => {
        if (
          !dispBlob ||
          !specBlob ||
          !maskBlob ||
          seq !== st.blobSeq ||
          !st.active ||
          !dom.feImageEl ||
          !dom.feSpecImageEl ||
          !dom.feMaskImageEl
        ) {
          return;
        }
        const nextDisp = URL.createObjectURL(dispBlob);
        const nextSpec = URL.createObjectURL(specBlob);
        const nextMask = URL.createObjectURL(maskBlob);
        const nextTint = tintBlob ? URL.createObjectURL(tintBlob) : null;

        const prevDisp = st.currentDispUrl;
        const prevSpec = st.currentSpecUrl;
        const prevMask = st.currentMaskUrl;
        const prevTint = st.currentTintUrl;

        st.currentDispUrl = nextDisp;
        st.currentSpecUrl = nextSpec;
        st.currentMaskUrl = nextMask;
        st.currentTintUrl = nextTint;

        dom.feImageEl.setAttribute("href", nextDisp);
        dom.feSpecImageEl.setAttribute("href", nextSpec);
        dom.feMaskImageEl.setAttribute("href", nextMask);
        if (nextTint && dom.tintImageEl) {
          dom.tintImageEl.setAttribute("href", nextTint);
        }

        if (prevDisp || prevSpec || prevMask || prevTint) {
          window.setTimeout(() => {
            if (prevDisp) URL.revokeObjectURL(prevDisp);
            if (prevSpec) URL.revokeObjectURL(prevSpec);
            if (prevMask) URL.revokeObjectURL(prevMask);
            if (prevTint) URL.revokeObjectURL(prevTint);
          }, 120);
        }
      });
    },
    []
  );

  const runFrame = useCallback(
    (initialNow: number) => {
      const step = (now: number) => {
        liveRef.current.rafId = 0;
        const groupEl = groupRef.current;
        if (!groupEl) return;

        const cfg = liveRef.current;
        if (!cfg.inView) {
          cfg.lastTs = 0;
          return;
        }
        const dt = cfg.lastTs
          ? Math.min((now - cfg.lastTs) / 1000, 1 / 30)
          : 1 / 60;
        if (cfg.lastTs) {
          const frameMs = now - cfg.lastTs;
          cfg.rollingFrameMs = cfg.rollingFrameMs * 0.9 + frameMs * 0.1;
        }
        cfg.lastTs = now;

        if (cfg.layoutDirty) {
          measureRestLayout();
        }

        const buckets = new Map<
          string,
          {
            member: RegisteredMember;
            live: ReturnType<RegisteredMember["readLive"]>;
            shape: ClusterShape;
          }[]
        >();
        let anyMemberMoving = false;
        const gRect = groupEl.getBoundingClientRect();
        const originX = gRect.left + groupEl.clientLeft;
        const originY = gRect.top + groupEl.clientTop;
        const explicitFuse = readFuseValue(cfg.fuse);

        for (const member of membersRef.current.values()) {
          const mLive = member.readLive();
          if (mLive.moving) anyMemberMoving = true;
          const mRect = member.el.getBoundingClientRect();
          if (mRect.width <= 0 || mRect.height <= 0) {
            cfg.layoutDirty = true;
            continue;
          }
          const bucketKey = member.clusterKey ?? "__default__";
          const w = Math.max(12, mRect.width);
          const h = Math.max(12, mRect.height);
          const cx = (mRect.left + mRect.right) * 0.5 - originX;
          const cy = (mRect.top + mRect.bottom) * 0.5 - originY;
          const scaleRatio = h / Math.max(1, member.restH);
          const r = Math.min(member.radius * scaleRatio, w * 0.5, h * 0.5);
          const hw = w * 0.5;
          const hh = h * 0.5;
          const shape: ClusterShape = {
            cx,
            cy,
            hw,
            hh,
            r,
            power: capsulePower(hw, hh),
          };
          const list = buckets.get(bucketKey);
          if (list) list.push({ member, live: mLive, shape });
          else buckets.set(bucketKey, [{ member, live: mLive, shape }]);
        }

        const activeClusterGroups: {
          items: {
            member: RegisteredMember;
            live: ReturnType<RegisteredMember["readLive"]>;
            shape: ClusterShape;
            opacity: number;
          }[];
          pairs: ClusterPair[];
        }[] = [];
        const gpuClusterComponents: {
          items: {
            member: RegisteredMember;
            live: ReturnType<RegisteredMember["readLive"]>;
            shape: ClusterShape;
            opacity: number;
          }[];
          pairs: ClusterPair[];
        }[] = [];
        const visibleMemberIds = new Set<string>();
        const clusteredMembers = new Set<string>();
        let anyViscosityMoving = false;
        const nextActivePairs = new Set<string>();
        const gpuSurface = groupSurfaceRef.current;
        const gpuCanvas = groupCanvasRef.current;

        for (const items of buckets.values()) {
          const visibleItems = items
            .map((it) => {
              const rawOp = parseFloat(getComputedStyle(it.member.el).opacity);
              const opacity = Number.isFinite(rawOp)
                ? Math.min(1, Math.max(0, rawOp))
                : 1;
              return { ...it, opacity };
            })
            .filter((it) => it.opacity > 0.01);

          for (const vi of visibleItems) {
            visibleMemberIds.add(vi.member.id);
          }

          const n = visibleItems.length;
          if (n === 0) continue;
          if (n === 1 && !gpuSurface) continue;

          const adj: number[][] = Array.from({ length: n }, () => []);
          const pairKs: ClusterPair[] = [];

          for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
              const a = visibleItems[i];
              const b = visibleItems[j];
              const minH = Math.min(a.shape.hh * 2, b.shape.hh * 2);
              const soft = cohesionSoftness(minH, cfg.softness);
              const gap = clusterGap(a.shape, b.shape);
              const pairId =
                a.member.id < b.member.id
                  ? `${a.member.id}|${b.member.id}`
                  : `${b.member.id}|${a.member.id}`;
              const wasActive = activePairsRef.current.has(pairId);

              const pairCanMelt =
                cfg.melt && a.live.melt !== false && b.live.melt !== false;

              let kTarget = 0;
              let enterActive = false;
              if (pairCanMelt) {
                if (explicitFuse !== undefined) {
                  if (explicitFuse > 0.05 && gap <= explicitFuse * 1.6) {
                    kTarget = explicitFuse;
                    enterActive = true;
                  }
                } else if (soft > 0) {
                  const join = cohesionJoin(gap, soft);
                  if (join > 0.001) {
                    enterActive = true;
                    kTarget = cohesionBridgeK(join, minH);
                    const relSpeed = Math.hypot(
                      a.live.vx - b.live.vx,
                      a.live.vy - b.live.vy
                    );
                    kTarget *= 1 + Math.min(0.28, relSpeed * 0.0008);
                  }
                }
              }

              const prevK =
                pairKRef.current.get(pairId) ?? (wasActive ? kTarget : 0);
              const k =
                explicitFuse !== undefined
                  ? kTarget
                  : prevK +
                    (kTarget - prevK) * (1 - Math.exp(-dt / VISCOSITY_TAU));
              const finalK =
                explicitFuse === undefined && Math.abs(k - kTarget) < 0.025
                  ? kTarget
                  : k;
              if (
                explicitFuse === undefined &&
                Math.abs(finalK - kTarget) >= 0.025
              ) {
                anyViscosityMoving = true;
              }
              if (finalK > 0.01) pairKRef.current.set(pairId, finalK);
              else pairKRef.current.delete(pairId);

              const keepActive =
                explicitFuse === undefined &&
                wasActive &&
                (gap < soft * 1.08 || finalK > 0.05);

              if (enterActive || keepActive) {
                nextActivePairs.add(pairId);
                adj[i].push(j);
                adj[j].push(i);
                if (finalK > 0.01) {
                  pairKs.push({ a: i, b: j, k: finalK });
                }
              }
            }
          }

          if (pairKs.length === 0 && !gpuSurface) continue;

          const seen = new Uint8Array(n);
          for (let i = 0; i < n; i++) {
            if (seen[i]) continue;
            if (adj[i].length === 0 && !gpuSurface) continue;
            const queue = [i];
            seen[i] = 1;
            const compIdx: number[] = [];
            const globalToLocal = new Map<number, number>();

            while (queue.length > 0) {
              const curr = queue.pop()!;
              globalToLocal.set(curr, compIdx.length);
              compIdx.push(curr);
              for (const nb of adj[curr]) {
                if (!seen[nb]) {
                  seen[nb] = 1;
                  queue.push(nb);
                }
              }
            }

            const compItems = compIdx.map((idx) => visibleItems[idx]);
            const compPairs: ClusterPair[] = [];
            for (const p of pairKs) {
              const la = globalToLocal.get(p.a);
              const lb = globalToLocal.get(p.b);
              if (la !== undefined && lb !== undefined) {
                compPairs.push({ a: la, b: lb, k: p.k });
              }
            }

            if (gpuSurface) {
              gpuClusterComponents.push({ items: compItems, pairs: compPairs });
            }

            if (compIdx.length < 2 || compPairs.length === 0) continue;

            for (const item of compItems) {
              clusteredMembers.add(item.member.id);
            }
            activeClusterGroups.push({ items: compItems, pairs: compPairs });
          }
        }

        activePairsRef.current = nextActivePairs;

        if (
          gpuSurface &&
          gpuCanvas &&
          typeof gpuSurface.renderClusters === "function"
        ) {
          try {
            const groupW = Math.max(32, Math.ceil(groupEl.offsetWidth));
            const groupH = Math.max(32, Math.ceil(groupEl.offsetHeight));
            const canvasW = groupW + GROUP_GPU_PAD * 2;
            const canvasH = groupH + GROUP_GPU_PAD * 2;
            const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
            const pw = Math.max(1, Math.round(canvasW * dpr));
            const ph = Math.max(1, Math.round(canvasH * dpr));

            gpuCanvas.style.display =
              gpuClusterComponents.length > 0 ? "block" : "none";
            gpuCanvas.style.left = `${-GROUP_GPU_PAD}px`;
            gpuCanvas.style.top = `${-GROUP_GPU_PAD}px`;
            gpuCanvas.style.width = `${canvasW}px`;
            gpuCanvas.style.height = `${canvasH}px`;
            if (gpuCanvas.width !== pw || gpuCanvas.height !== ph) {
              gpuCanvas.width = pw;
              gpuCanvas.height = ph;
              cfg.backdropDirty = true;
            }

            const wantLive = cfg.liveBackdrop || cfg.dynamicBackdrop;
            if (
              (cfg.backdropDirty || (wantLive && now - cfg.lastSnapAt >= 33)) &&
              gpuClusterComponents.length > 0
            ) {
              cfg.backdropDirty = false;
              cfg.lastSnapAt = now;
              let snap = groupSnapRef.current;
              if (!snap) {
                snap = document.createElement("canvas");
                groupSnapRef.current = snap;
              }
              const excludes: Element[] = [gpuCanvas];
              for (const m of membersRef.current.values()) {
                excludes.push(m.el);
              }
              const snapRes = captureDomSnapshot(snap, {
                left: originX - GROUP_GPU_PAD,
                top: originY - GROUP_GPU_PAD,
                width: canvasW,
                height: canvasH,
                dpr,
                exclude: excludes,
                onStale: () => {
                  cfg.backdropDirty = true;
                  if (!liveRef.current.rafId && !liveRef.current.microQueued) {
                    liveRef.current.rafId = requestAnimationFrame(step);
                  }
                },
              });
              cfg.dynamicBackdrop = snapRes.hasDynamic;
              gpuSurface.uploadBackdrop(snap, [
                GROUP_GPU_PAD * dpr,
                GROUP_GPU_PAD * dpr,
                (GROUP_GPU_PAD + groupW) * dpr,
                (GROUP_GPU_PAD + groupH) * dpr,
              ]);
            }

            const isDark = document.documentElement.classList.contains("dark");
            const veil: readonly [number, number, number, number] = isDark
              ? [0.11, 0.11, 0.13, 0.28]
              : [1, 1, 1, 0.28];

            const draws: GlassClusterDrawInput[] = [];
            for (const comp of gpuClusterComponents) {
              const compFuse =
                comp.pairs.length === 0
                  ? 0
                  : explicitFuse !== undefined
                    ? explicitFuse
                    : Math.max(...comp.pairs.map((p) => p.k));

              const shapes: GlassShapeInput[] = [];
              let allTinted = true;
              let avgTintScale = 0;
              let maxPress = 0;
              let pressBend = 0;
              let bestGlow: [number, number, number] | null = null;

              for (const item of comp.items) {
                const rawScale =
                  item.member.el.style.getPropertyValue("--glass-tint-scale");
                const tintScale = rawScale
                  ? Math.max(0, Math.min(1, parseFloat(rawScale)))
                  : 1;
                avgTintScale += tintScale;
                if (item.live.material !== "tinted") allTinted = false;

                if (item.live.press > maxPress) {
                  maxPress = item.live.press;
                  pressBend = item.live.tx * 0.015;
                } else if (
                  Math.abs(item.live.tx) >
                  Math.abs(pressBend) / 0.015
                ) {
                  pressBend = item.live.tx * 0.015;
                }
                if (item.live.glowO > 0.005) {
                  const gx =
                    item.shape.cx +
                    GROUP_GPU_PAD +
                    (item.live.glowX - 0.5) * item.shape.hw * 2;
                  const gy =
                    item.shape.cy +
                    GROUP_GPU_PAD +
                    (item.live.glowY - 0.5) * item.shape.hh * 2;
                  const ga = Math.min(1, item.live.glowO * 1.45);
                  if (!bestGlow || ga > bestGlow[2]) {
                    bestGlow = [gx, gy, ga];
                  }
                }

                const parsed =
                  item.live.material === "tinted"
                    ? parseCssColorRgba(item.live.color)
                    : null;
                let shapeTint: [number, number, number, number];
                if (parsed) {
                  const targetA = Math.min(0.88, parsed[3] * 0.88);
                  shapeTint = [
                    veil[0] + (parsed[0] - veil[0]) * tintScale,
                    veil[1] + (parsed[1] - veil[1]) * tintScale,
                    veil[2] + (parsed[2] - veil[2]) * tintScale,
                    (veil[3] + (targetA - veil[3]) * tintScale) * item.opacity,
                  ];
                } else {
                  const a = item.live.tint * tintScale * 0.78 * item.opacity;
                  shapeTint = [veil[0], veil[1], veil[2], a];
                }

                const w = item.shape.hw * 2;
                const h = item.shape.hh * 2;
                const isCapsule =
                  item.shape.r >= Math.min(item.shape.hw, item.shape.hh) * 0.96;
                shapes.push({
                  x: item.shape.cx - item.shape.hw + GROUP_GPU_PAD,
                  y: item.shape.cy - item.shape.hh + GROUP_GPU_PAD,
                  width: w,
                  height: h,
                  radius: isCapsule ? "capsule" : item.shape.r,
                  tint: shapeTint,
                });
              }

              avgTintScale /= Math.max(1, comp.items.length);
              draws.push({
                shapes,
                material: allTinted && avgTintScale > 0.45 ? "tinted" : "clear",
                fuse: compFuse,
                pressAmount: maxPress,
                pressBend,
                glow: bestGlow,
              });
            }

            const lightMoving = stepLightTracker(
              cfg.lightTracker,
              originX + groupW * 0.5,
              originY + groupH * 0.5,
              cfg.cursorX,
              cfg.cursorY,
              cfg.cursorActive,
              dt
            );

            const gpuRes = gpuSurface.renderClusters(
              pw,
              ph,
              {
                dpr,
                blur: cfg.blur,
                refractionLevel: cfg.refractionLevel,
                specularOpacity: cfg.specularOpacity,
                specularSaturation: cfg.specularSaturation,
                initialDark: isDark,
                adaptive: true,
                cursorDir: [cfg.lightTracker.x, cfg.lightTracker.y],
                cursorMix: cfg.lightTracker.mix,
                timeSec: now * 0.001,
                dtSec: dt,
              },
              draws
            );

            for (let sIdx = 0; sIdx < MAX_CLUSTERS; sIdx++) {
              hideSlot(sIdx);
            }
            for (const member of membersRef.current.values()) {
              member.setClustered(visibleMemberIds.has(member.id));
            }

            if (
              anyMemberMoving ||
              anyViscosityMoving ||
              gpuRes.moving ||
              lightMoving ||
              cfg.liveBackdrop ||
              cfg.dynamicBackdrop
            ) {
              if (!liveRef.current.rafId) {
                liveRef.current.rafId = requestAnimationFrame(step);
              }
            } else {
              cfg.lastTs = 0;
            }
            return;
          } catch {
            groupSurfaceRef.current = null;
          }
        }

        if (gpuCanvas) gpuCanvas.style.display = "none";

        for (const member of membersRef.current.values()) {
          member.setClustered(clusteredMembers.has(member.id));
        }

        const slotCount = Math.min(activeClusterGroups.length, MAX_CLUSTERS);
        for (let sIdx = 0; sIdx < MAX_CLUSTERS; sIdx++) {
          if (sIdx >= slotCount) {
            hideSlot(sIdx);
            continue;
          }

          const cluster = activeClusterGroups[sIdx];
          const dom = slotDomsRef.current[sIdx];
          const st = slotStatesRef.current[sIdx];
          if (!dom.root || !dom.contourSvg || !dom.backdrop || !dom.shadowSvg) {
            continue;
          }

          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          let minHalf = Infinity;
          let maxPress = 0;

          for (const item of cluster.items) {
            const { cx, cy, hw, hh } = item.shape;
            if (cx - hw < minX) minX = cx - hw;
            if (cy - hh < minY) minY = cy - hh;
            if (cx + hw > maxX) maxX = cx + hw;
            if (cy + hh > maxY) maxY = cy + hh;
            const sh = Math.min(hw, hh);
            if (sh < minHalf) minHalf = sh;
            if (item.live.press > maxPress) maxPress = item.live.press;
          }
          const pressBoost = 1 + 0.35 * Math.max(0, maxPress);

          const wasActive = st.active;
          const needReanchor =
            !wasActive ||
            minX < st.layerX + LAYER_MARGIN ||
            minY < st.layerY + LAYER_MARGIN ||
            maxX > st.layerX + st.layerW - LAYER_MARGIN ||
            maxY > st.layerY + st.layerH - LAYER_MARGIN ||
            st.layerW > maxX - minX + BLEED_PX * 3.5 ||
            st.layerH > maxY - minY + BLEED_PX * 3.5;

          const layerX = needReanchor ? Math.floor(minX - BLEED_PX) : st.layerX;
          const layerY = needReanchor ? Math.floor(minY - BLEED_PX) : st.layerY;
          const layerW = needReanchor
            ? Math.max(32, Math.ceil(maxX - minX + BLEED_PX * 2))
            : st.layerW;
          const layerH = needReanchor
            ? Math.max(32, Math.ceil(maxY - minY + BLEED_PX * 2))
            : st.layerH;

          const localShapes: ClusterShape[] = cluster.items.map((item) => ({
            ...item.shape,
            cx: item.shape.cx - layerX,
            cy: item.shape.cy - layerY,
          }));

          const tintMembers: ClusterTintMember[] = cluster.items.map((item) => {
            const rawScale =
              item.member.el.style.getPropertyValue("--glass-tint-scale");
            const tintScale = rawScale
              ? Math.max(0, Math.min(1, parseFloat(rawScale)))
              : 1;
            const parsed = parseCssRgba(item.live.color);
            const rgba: [number, number, number, number] | null = parsed
              ? [parsed[0], parsed[1], parsed[2], parsed[3] * tintScale]
              : null;
            return {
              isClear: item.live.material === "clear",
              tint: item.live.tint * tintScale,
              rgba,
            };
          });

          const step = layerW > 460 ? 2 : 1.5;
          const contour = extractClusterContour(
            localShapes,
            cluster.pairs,
            layerW,
            layerH,
            step
          );

          st.active = true;
          st.layerX = layerX;
          st.layerY = layerY;
          st.layerW = layerW;
          st.layerH = layerH;

          dom.root.style.display = "block";
          dom.root.style.left = `${layerX}px`;
          dom.root.style.top = `${layerY}px`;
          dom.root.style.width = `${layerW}px`;
          dom.root.style.height = `${layerH}px`;

          const vb = `0 0 ${layerW} ${layerH}`;
          if (dom.tintSvg && dom.tintSvg.getAttribute("viewBox") !== vb) {
            dom.tintSvg.setAttribute("viewBox", vb);
          }
          if (dom.contourSvg.getAttribute("viewBox") !== vb) {
            dom.contourSvg.setAttribute("viewBox", vb);
          }
          if (dom.shadowSvg.getAttribute("viewBox") !== vb) {
            dom.shadowSvg.setAttribute("viewBox", vb);
          }

          dom.shadowPath?.setAttribute("d", contour.path);
          dom.clipPathEl?.setAttribute("d", contour.path);
          dom.clearFillPath?.setAttribute("d", contour.path);
          dom.hairlinePath?.setAttribute("d", contour.path);

          // Subtle shared press glow inside the merged boundary
          let glowSlot = 0;
          for (
            let i = 0;
            i < cluster.items.length && glowSlot < MAX_PRESS_GLOWS;
            i++
          ) {
            const item = cluster.items[i];
            if (item.live.glowO <= 0.02) continue;
            const el = dom.glowCircles[glowSlot++];
            if (!el) continue;
            const gx =
              item.shape.cx -
              layerX +
              (item.live.glowX - 0.5) * item.shape.hw * 2;
            const gy =
              item.shape.cy -
              layerY +
              (item.live.glowY - 0.5) * item.shape.hh * 2;
            el.style.display = "block";
            el.setAttribute("cx", gx.toFixed(1));
            el.setAttribute("cy", gy.toFixed(1));
            el.setAttribute(
              "r",
              Math.max(
                48,
                Math.max(item.shape.hw, item.shape.hh) * 1.25
              ).toFixed(0)
            );
            el.setAttribute("opacity", (item.live.glowO * 0.75).toFixed(2));
          }
          for (let j = glowSlot; j < MAX_PRESS_GLOWS; j++) {
            const el = dom.glowCircles[j];
            if (el) el.style.display = "none";
          }

          if (cfg.canUrlRefract && cfg.refraction) {
            const bezel = Math.max(4, Math.min(18, Math.floor(minHalf) - 2));
            const isDark = document.documentElement.classList.contains("dark");
            const tintSig = tintMembers
              .map((t) =>
                t.isClear
                  ? `c${t.tint.toFixed(2)}`
                  : t.rgba
                    ? t.rgba[3].toFixed(2)
                    : "n"
              )
              .join(",");
            const sig = `${isDark ? "d" : "l"}|${layerX},${layerY},${layerW}x${layerH}|${localShapes
              .map(
                (s) =>
                  `${s.cx.toFixed(1)},${s.cy.toFixed(1)},${s.hw.toFixed(1)},${s.hh.toFixed(1)}`
              )
              .join(
                ";"
              )}|${cluster.pairs.map((p) => p.k.toFixed(2)).join(",")}|${tintSig}`;

            const dynamicScale =
              cfg.rollingFrameMs > 26
                ? 0.65
                : cfg.rollingFrameMs > 20
                  ? 0.75
                  : 1;
            const isMoving =
              anyMemberMoving ||
              anyViscosityMoving ||
              (explicitFuse ?? 0) > 0.05;
            const minInterval =
              layerW * layerH <= 60_000 ? 0 : 1000 / Math.max(10, cfg.mapHz);
            const sigChanged = sig !== st.lastSignature;

            if (
              !wasActive ||
              needReanchor ||
              (!isMoving && (sigChanged || st.lastScale < 2))
            ) {
              if (st.idleTimer) {
                window.clearTimeout(st.idleTimer);
                st.idleTimer = 0;
              }
              const snapScale = isMoving ? 1 : 2;
              updateSlotMaps(
                sIdx,
                localShapes,
                cluster.pairs,
                tintMembers,
                contour.path,
                layerW,
                layerH,
                bezel,
                snapScale,
                pressBoost,
                true
              );
              st.lastMapAt = now;
              st.lastSignature = sig;
              st.lastScale = snapScale;
            } else if (sigChanged && now - st.lastMapAt >= minInterval) {
              updateSlotMaps(
                sIdx,
                localShapes,
                cluster.pairs,
                tintMembers,
                contour.path,
                layerW,
                layerH,
                bezel,
                dynamicScale,
                pressBoost,
                false
              );
              st.lastMapAt = now;
              st.lastSignature = sig;
              st.lastScale = dynamicScale;
            } else if (dom.feDispREl) {
              const maxDisp = clusterBezelMaxDisp(bezel);
              setDisplacementScales(
                dom,
                maxDisp * cfg.refractionLevel * pressBoost,
                cfg.chromatic
              );
            }

            if (isMoving && st.lastScale < 2 && (sigChanged || !st.idleTimer)) {
              if (st.idleTimer) window.clearTimeout(st.idleTimer);
              const snapShapes = localShapes;
              const snapPairs = cluster.pairs;
              const snapTint = tintMembers;
              const snapPath = contour.path;
              const snapW = layerW;
              const snapH = layerH;
              const snapSig = sig;
              st.idleTimer = window.setTimeout(() => {
                if (!st.active) return;
                updateSlotMaps(
                  sIdx,
                  snapShapes,
                  snapPairs,
                  snapTint,
                  snapPath,
                  snapW,
                  snapH,
                  bezel,
                  2,
                  pressBoost,
                  false
                );
                st.lastSignature = snapSig;
                st.lastScale = 2;
                st.idleTimer = 0;
              }, 140);
            }
          }
        }

        if (anyMemberMoving || anyViscosityMoving) {
          liveRef.current.rafId = requestAnimationFrame(step);
        } else {
          cfg.lastTs = 0;
        }
      };

      step(initialNow);
    },
    [hideSlot, measureRestLayout, updateSlotMaps]
  );

  const scheduleTick = useCallback(() => {
    const cfg = liveRef.current;
    if (!cfg.inView || cfg.rafId || cfg.microQueued) return;
    cfg.rafId = requestAnimationFrame((ts) => runFrame(ts));
  }, [runFrame]);

  const flushTickSoon = useCallback(() => {
    const cfg = liveRef.current;
    if (cfg.rafId) {
      cancelAnimationFrame(cfg.rafId);
      cfg.rafId = 0;
    }
    if (cfg.microQueued) return;
    cfg.microQueued = true;
    queueMicrotask(() => {
      if (!liveRef.current.microQueued) return;
      liveRef.current.microQueued = false;
      runFrame(performance.now());
    });
  }, [runFrame]);

  const memberRoRef = useRef<ResizeObserver | null>(null);

  const contextValue = useMemo<LiquidGlassGroupContextValue>(
    () => ({
      register: (member) => {
        const record: RegisteredMember = {
          ...member,
          restCx: 0,
          restCy: 0,
          restW: 0,
          restH: 0,
          radius: 20,
        };
        membersRef.current.set(member.id, record);
        memberRoRef.current?.observe(member.el);
        liveRef.current.layoutDirty = true;
        liveRef.current.backdropDirty = true;
        scheduleTick();
        return () => {
          memberRoRef.current?.unobserve(member.el);
          membersRef.current.delete(member.id);
          liveRef.current.layoutDirty = true;
          liveRef.current.backdropDirty = true;
          scheduleTick();
        };
      },
      notifyMove: () => {
        flushTickSoon();
      },
      notifyGeometryChange: () => {
        liveRef.current.layoutDirty = true;
        liveRef.current.backdropDirty = true;
        scheduleTick();
      },
    }),
    [flushTickSoon, scheduleTick]
  );

  useEffect(() => {
    if (renderer === "svg" || !isGlassGpuSupported()) {
      setWebgpuReady(false);
      return;
    }
    let alive = true;
    void ensureGlassRuntime().then((rt) => {
      if (alive && rt) setWebgpuReady(true);
    });
    return () => {
      alive = false;
    };
  }, [renderer]);

  useEffect(() => {
    if (!webgpuReady || renderer === "svg") return;
    const canvas = groupCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let surface: AnyGlassSurface | null = null;
    void ensureGlassRuntime().then((rt) => {
      if (cancelled || !rt) return;
      try {
        surface = rt.createSurface(canvas);
        groupSurfaceRef.current = surface;
        liveRef.current.backdropDirty = true;
        liveRef.current.layoutDirty = true;
        scheduleTick();
      } catch {
        surface?.destroy();
        surface = null;
      }
    });
    return () => {
      cancelled = true;
      groupSurfaceRef.current = null;
      surface?.destroy();
    };
  }, [webgpuReady, renderer, scheduleTick]);

  useLayoutEffect(() => {
    const groupEl = groupRef.current;
    if (!groupEl) return;
    const onResize = () => {
      liveRef.current.layoutDirty = true;
      liveRef.current.backdropDirty = true;
      scheduleTick();
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        liveRef.current.inView = entry.isIntersecting;
        if (entry.isIntersecting) {
          liveRef.current.backdropDirty = true;
          scheduleTick();
        }
      },
      { rootMargin: "160px" }
    );
    io.observe(groupEl);
    const ro = new ResizeObserver(onResize);
    memberRoRef.current = ro;
    ro.observe(groupEl);
    for (const m of membersRef.current.values()) {
      ro.observe(m.el);
    }
    let mounted = true;
    const themeObserver = new MutationObserver(onResize);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });
    const onScroll = () => {
      liveRef.current.backdropDirty = true;
      scheduleTick();
    };
    let wasNearCursor = false;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const cfg = liveRef.current;
      cfg.cursorX = e.clientX;
      cfg.cursorY = e.clientY;
      cfg.cursorActive = true;
      const r = groupEl.getBoundingClientRect();
      if (r.bottom < -720 || r.top > window.innerHeight + 720) {
        wasNearCursor = false;
        return;
      }
      const dist = Math.hypot(
        e.clientX - (r.left + r.width * 0.5),
        e.clientY - (r.top + r.height * 0.5)
      );
      const near = dist <= 720;
      if (near || wasNearCursor) {
        wasNearCursor = near;
        scheduleTick();
      }
    };
    const onPointerLeave = () => {
      if (!liveRef.current.cursorActive) return;
      liveRef.current.cursorActive = false;
      wasNearCursor = false;
      scheduleTick();
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("scroll", onScroll, {
      passive: true,
      capture: true,
    });
    document.fonts?.ready.then(() => {
      if (mounted) onResize();
    });
    return () => {
      mounted = false;
      memberRoRef.current = null;
      io.disconnect();
      themeObserver.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [scheduleTick]);

  useEffect(() => {
    if (!fuse || typeof fuse === "number") return;
    return fuse.on("change", () => flushTickSoon());
  }, [flushTickSoon, fuse]);

  useLayoutEffect(() => {
    liveRef.current.layoutDirty = true;
    scheduleTick();
  });

  useEffect(() => {
    const states = slotStatesRef.current;
    const cfg = liveRef.current;
    cfg.layoutDirty = true;
    scheduleTick();
    return () => {
      cfg.microQueued = false;
      if (cfg.rafId) {
        cancelAnimationFrame(cfg.rafId);
        cfg.rafId = 0;
      }
      for (const st of states) {
        st.active = false;
        st.lastSignature = "";
        if (st.idleTimer) {
          window.clearTimeout(st.idleTimer);
          st.idleTimer = 0;
        }
        if (st.currentDispUrl) URL.revokeObjectURL(st.currentDispUrl);
        if (st.currentSpecUrl) URL.revokeObjectURL(st.currentSpecUrl);
        if (st.currentMaskUrl) URL.revokeObjectURL(st.currentMaskUrl);
        if (st.currentTintUrl) URL.revokeObjectURL(st.currentTintUrl);
        st.currentDispUrl = null;
        st.currentSpecUrl = null;
        st.currentMaskUrl = null;
        st.currentTintUrl = null;
      }
    };
  }, [scheduleTick]);

  return (
    <LiquidGlassGroupContext.Provider value={contextValue}>
      <div
        ref={groupRef}
        style={style}
        className={cn(
          "relative [&>[data-glass-material]]:relative [&>[data-glass-material]]:z-[2] [&_a]:relative [&_a]:z-[2] [&_button]:relative [&_button]:z-[2]",
          className
        )}
      >
        {webgpuReady && (
          <canvas
            ref={groupCanvasRef}
            data-glass-webgpu-canvas=""
            className="pointer-events-none absolute top-0 left-0 z-0"
            style={{ display: "none" }}
          />
        )}
        {SLOT_KEYS.map((slotKey, sIdx) => {
          const clipId = `${baseId}-clip-${sIdx}`;
          const lensId = `${baseId}-lens-${sIdx}`;
          const pressGradId = `${baseId}-pgrad-${sIdx}`;
          const useUrlFilter = canUrlRefract && refraction;

          return (
            <Fragment key={slotKey}>
              {/* Always-mounted 0px defs host outside display:none slot */}
              <svg
                aria-hidden="true"
                colorInterpolationFilters="sRGB"
                style={{
                  position: "fixed",
                  width: 0,
                  height: 0,
                  overflow: "hidden",
                  pointerEvents: "none",
                }}
              >
                <defs>
                  <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
                    <path
                      ref={(node) => {
                        slotDomsRef.current[sIdx].clipPathEl = node;
                      }}
                    />
                  </clipPath>
                  <filter
                    id={lensId}
                    ref={(node) => {
                      slotDomsRef.current[sIdx].filterEl = node;
                    }}
                    filterUnits="userSpaceOnUse"
                    x={0}
                    y={0}
                    width={100}
                    height={100}
                    colorInterpolationFilters="sRGB"
                  >
                    <feGaussianBlur
                      in="SourceGraphic"
                      stdDeviation={blur}
                      result="blurred_source"
                    />
                    <feImage
                      ref={(node) => {
                        slotDomsRef.current[sIdx].feImageEl = node;
                      }}
                      x={0}
                      y={0}
                      width={100}
                      height={100}
                      preserveAspectRatio="none"
                      result="displacement_map"
                    />
                    <feDisplacementMap
                      ref={(node) => {
                        slotDomsRef.current[sIdx].feDispREl = node;
                      }}
                      in="blurred_source"
                      in2="displacement_map"
                      scale={67}
                      xChannelSelector="R"
                      yChannelSelector="G"
                      result="disp_r"
                    />
                    <feDisplacementMap
                      ref={(node) => {
                        slotDomsRef.current[sIdx].feDispGBEl = node;
                      }}
                      in="blurred_source"
                      in2="displacement_map"
                      scale={67}
                      xChannelSelector="R"
                      yChannelSelector="G"
                      result="disp_gb"
                    />
                    <feColorMatrix
                      in="disp_r"
                      type="matrix"
                      values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                      result="only_r"
                    />
                    <feColorMatrix
                      in="disp_gb"
                      type="matrix"
                      values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"
                      result="only_gb"
                    />
                    <feComposite
                      in="only_r"
                      in2="only_gb"
                      operator="arithmetic"
                      k1={0}
                      k2={1}
                      k3={1}
                      k4={0}
                      result="displaced"
                    />
                    <feColorMatrix
                      in="displaced"
                      type="saturate"
                      values={String(specularSaturation)}
                      result="displaced_saturated"
                    />
                    <feImage
                      ref={(node) => {
                        slotDomsRef.current[sIdx].feSpecImageEl = node;
                      }}
                      x={0}
                      y={0}
                      width={100}
                      height={100}
                      preserveAspectRatio="none"
                      result="specular_layer"
                    />
                    <feComposite
                      in="displaced_saturated"
                      in2="specular_layer"
                      operator="in"
                      result="specular_saturated"
                    />
                    <feComponentTransfer
                      in="specular_layer"
                      result="specular_faded"
                    >
                      <feFuncA type="linear" slope={specularOpacity} />
                    </feComponentTransfer>
                    <feBlend
                      in="specular_saturated"
                      in2="displaced"
                      mode="normal"
                      result="withSaturation"
                    />
                    <feBlend
                      in="specular_faded"
                      in2="withSaturation"
                      mode="normal"
                      result="lens_out"
                    />
                    <feImage
                      ref={(node) => {
                        slotDomsRef.current[sIdx].feMaskImageEl = node;
                      }}
                      x={0}
                      y={0}
                      width={100}
                      height={100}
                      preserveAspectRatio="none"
                      result="contour_mask"
                    />
                    <feComposite
                      in="lens_out"
                      in2="contour_mask"
                      operator="in"
                    />
                  </filter>
                </defs>
              </svg>

              <div
                data-glass-cluster-slot=""
                ref={(node) => {
                  slotDomsRef.current[sIdx].root = node;
                }}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 z-0"
                style={{ display: "none" }}
              >
                {/* 1. Unified elevation shadow */}
                <svg
                  ref={(node) => {
                    slotDomsRef.current[sIdx].shadowSvg = node;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 size-full"
                  style={{
                    filter: "blur(9px)",
                    transform: "translateY(4px)",
                  }}
                >
                  <path
                    ref={(node) => {
                      slotDomsRef.current[sIdx].shadowPath = node;
                    }}
                    className="fill-black/10 dark:fill-black/42"
                  />
                </svg>

                {/* 2. Clear tint / Voronoi color fill BELOW backdrop so lens refracts & specular stays un-dimmed */}
                <svg
                  ref={(node) => {
                    slotDomsRef.current[sIdx].tintSvg = node;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 size-full"
                >
                  <g clipPath={`url(#${clipId})`}>
                    <path
                      ref={(node) => {
                        slotDomsRef.current[sIdx].clearFillPath = node;
                      }}
                      className="fill-white/35 dark:fill-zinc-900/35"
                    />
                    <image
                      ref={(node) => {
                        slotDomsRef.current[sIdx].tintImageEl = node;
                      }}
                      x={0}
                      y={0}
                      width={100}
                      height={100}
                      preserveAspectRatio="none"
                      style={{ display: "none" }}
                    />
                  </g>
                </svg>

                {/* 3. Refractive backdrop layer (no CSS clipPath in Chromium; trimmed inside #lensId) */}
                <div
                  ref={(node) => {
                    slotDomsRef.current[sIdx].backdrop = node;
                  }}
                  className={cn(
                    "pointer-events-none absolute inset-0 size-full",
                    !useUrlFilter && "backdrop-blur-md"
                  )}
                  style={
                    useUrlFilter
                      ? {
                          backdropFilter: `url(#${lensId})`,
                          WebkitBackdropFilter: `url(#${lensId})`,
                        }
                      : {
                          clipPath: `url(#${clipId})`,
                          WebkitClipPath: `url(#${clipId})`,
                        }
                  }
                />

                {/* 4. Shared press glow + edge hairline ABOVE backdrop */}
                <svg
                  ref={(node) => {
                    slotDomsRef.current[sIdx].contourSvg = node;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 size-full"
                >
                  <defs>
                    <radialGradient id={pressGradId}>
                      <stop
                        offset="0%"
                        stopColor="#ffffff"
                        stopOpacity="0.28"
                      />
                      <stop offset="72%" stopColor="#ffffff" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  <g clipPath={`url(#${clipId})`}>
                    {GLOW_KEYS.map((gk, gIdx) => (
                      <circle
                        key={gk}
                        ref={(node) => {
                          slotDomsRef.current[sIdx].glowCircles[gIdx] = node;
                        }}
                        fill={`url(#${pressGradId})`}
                        style={{ display: "none" }}
                      />
                    ))}
                    <path
                      ref={(node) => {
                        slotDomsRef.current[sIdx].hairlinePath = node;
                      }}
                      fill="none"
                      className="stroke-black/10 dark:stroke-white/15"
                      strokeWidth={1.5}
                    />
                  </g>
                </svg>
              </div>
            </Fragment>
          );
        })}
        {children}
      </div>
    </LiquidGlassGroupContext.Provider>
  );
}

export default LiquidGlassGroup;
