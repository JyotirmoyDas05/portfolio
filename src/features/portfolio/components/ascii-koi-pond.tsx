"use client";

import { useEffect, useRef } from "react";

import { useIsInViewport } from "@/hooks/use-is-in-viewport";
import { useMediaQuery } from "@/hooks/use-media-query";

const CELL = 10;
const ALPHA_BUCKETS = 12;
const BASE_ALPHA = 0.05;
const WATER_MAX_ALPHA = 0.34;
const KOI_ALPHA_CEIL = 0.56;
const TARGET_FPS = 30;
const FRAME_MS = 1000 / TARGET_FPS;
const MAX_DT = 0.033;
const MAX_PELLETS = 9;
const PELLET_COOLDOWN_MS = 320;
const PELLET_LIFETIME = 11.0;
const STARTLE_COOLDOWN_MS = 280;
const MAX_JOINT_BEND = 0.42;
const HINT_STORAGE_KEY = "jd:pond-hint-seen";
const BLOOM_HINT_STORAGE_KEY = "jd:pond-bloom-hint-seen";
const BLOOM_HINT_FEED_THRESHOLD = 5;

type KoiVariety = "kohaku" | "tancho" | "sumi" | "fry";
type KoiFsm = "cruise" | "feed" | "investigate" | "dwell" | "satiated";

interface Vec2 {
  x: number;
  y: number;
}

interface ThemePalette {
  ink: string;
  accent: string;
  isDark: boolean;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number;
  strength: number;
}

interface Pellet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

interface LilyPad {
  nx: number;
  ny: number;
  radius: number;
  notchAngle: number;
  phase: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

interface KoiTrait {
  variety: KoiVariety;
  length: number;
  width: number;
  jointCount: number;
  segLen: number;
  baseSpeed: number;
  omegaCap: number;
  accel: number;
  tailAmp: number;
  kWave: number;
  visionRadius: number;
  senseInterval: number;
  drive: number;
  timidity: number;
  chaseMult: number;
  bodyAlphaMax: number;
  approachBias: number;
}

interface Koi {
  id: number;
  trait: KoiTrait;
  x: number;
  y: number;
  angle: number;
  angVel: number;
  ouBias: number;
  speed: number;
  phase: number;
  joints: Vec2[];
  waypoints: Vec2[];
  legTimer: number;
  fsm: KoiFsm;
  targetPelletId: number | null;
  commitUntil: number;
  senseTimer: number;
  stateTimer: number;
  burstTimer: number;
  burstActiveUntil: number;
  satiety: number;
  startleDelay: number;
  startleAngle: number | null;
  ignoredPellets: Map<number, number>;
}

interface PondState {
  width: number;
  height: number;
  cols: number;
  rows: number;
  isMobile: boolean;
  isNight: boolean;
  nextPelletId: number;
  kois: Koi[];
  pads: LilyPad[];
  ripples: Ripple[];
  pellets: Pellet[];
  fireflies: Firefly[];
  ambientTime: number;
  lastPelletAt: number;
  lastInvestigateRippleAt: number;
}

const VARIETY_SPECS: Record<
  KoiVariety,
  Omit<KoiTrait, "variety" | "approachBias" | "jointCount" | "segLen">
> = {
  kohaku: {
    length: 64,
    width: 14,
    baseSpeed: 28,
    omegaCap: 0.85,
    accel: 3.2,
    tailAmp: 5.5,
    kWave: 4.1,
    visionRadius: 270,
    senseInterval: 0.14,
    drive: 0.85,
    timidity: 0.85,
    chaseMult: 1.75,
    bodyAlphaMax: 0.42,
  },
  tancho: {
    length: 54,
    width: 12,
    baseSpeed: 33,
    omegaCap: 0.95,
    accel: 4.2,
    tailAmp: 5.2,
    kWave: 4.4,
    visionRadius: 310,
    senseInterval: 0.09,
    drive: 0.92,
    timidity: 1.15,
    chaseMult: 2.0,
    bodyAlphaMax: 0.4,
  },
  sumi: {
    length: 58,
    width: 13,
    baseSpeed: 23,
    omegaCap: 0.75,
    accel: 2.6,
    tailAmp: 4.8,
    kWave: 3.9,
    visionRadius: 210,
    senseInterval: 0.22,
    drive: 0.62,
    timidity: 0.55,
    chaseMult: 1.55,
    bodyAlphaMax: KOI_ALPHA_CEIL,
  },
  fry: {
    length: 38,
    width: 9.5,
    baseSpeed: 42,
    omegaCap: 1.75,
    accel: 5.0,
    tailAmp: 4.2,
    kWave: 4.6,
    visionRadius: 150,
    senseInterval: 0.25,
    drive: 0.18,
    timidity: 1.35,
    chaseMult: 1.65,
    bodyAlphaMax: 0.36,
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function readThemePalette(probe: HTMLElement): ThemePalette {
  const isDark = document.documentElement.classList.contains("dark");
  probe.style.color = "var(--foreground)";
  const ink = getComputedStyle(probe).color || (isDark ? "#fafafa" : "#09090b");
  probe.style.color = "var(--destructive)";
  const accent = getComputedStyle(probe).color || "#dc2626";
  return { ink, accent, isDark };
}

function isNightHour(): boolean {
  const hour = new Date().getHours();
  return hour >= 20 || hour < 5;
}

function markHintSeen(key = HINT_STORAGE_KEY): void {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // ignore private-mode storage errors
  }
}

function readHintSeen(key = HINT_STORAGE_KEY): boolean {
  try {
    return Boolean(localStorage.getItem(key));
  } catch {
    return false;
  }
}

function rebuildSpine(koi: Koi, curlPerJoint = 0): void {
  const { jointCount, segLen } = koi.trait;
  const joints: Vec2[] = [{ x: koi.x, y: koi.y }];
  let backAngle = wrapAngle(koi.angle + Math.PI);

  for (let i = 1; i < jointCount; i++) {
    backAngle = wrapAngle(backAngle + curlPerJoint * i * 0.35);
    const prev = joints[i - 1];
    joints.push({
      x: prev.x + Math.cos(backAngle) * segLen,
      y: prev.y + Math.sin(backAngle) * segLen,
    });
  }
  koi.joints = joints;
}

function updateSpineChain(koi: Koi, width: number, height: number): void {
  const { joints, trait } = koi;
  const { segLen } = trait;
  joints[0].x = koi.x;
  joints[0].y = koi.y;

  let prevDir = wrapAngle(koi.angle + Math.PI);
  for (let i = 1; i < joints.length; i++) {
    const lead = joints[i - 1];
    const curr = joints[i];
    let dir = Math.atan2(curr.y - lead.y, curr.x - lead.x);
    if (i > 1) {
      dir = wrapAngle(
        prevDir +
          clamp(wrapAngle(dir - prevDir), -MAX_JOINT_BEND, MAX_JOINT_BEND)
      );
    }
    curr.x = clamp(lead.x + Math.cos(dir) * segLen, 6, width - 6);
    curr.y = clamp(lead.y + Math.sin(dir) * segLen, 6, height - 6);
    prevDir = Math.atan2(curr.y - lead.y, curr.x - lead.x);
  }
}

function segmentIntersectsRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  let tMin = 0;
  let tMax = 1;

  const axes: Array<[number, number, number, number]> = [
    [ax, dx, rx - rw, rx + rw],
    [ay, dy, ry - rh, ry + rh],
  ];

  for (const [p, d, bMin, bMax] of axes) {
    if (Math.abs(d) < 1e-6) {
      if (p < bMin || p > bMax) return false;
      continue;
    }
    let t1 = (bMin - p) / d;
    let t2 = (bMax - p) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return true;
}

function pickRoamWaypoints(
  koi: Koi,
  width: number,
  height: number,
  isMobile: boolean
): void {
  const margin = isMobile ? 22 : 28;
  const markCx = width * 0.5;
  const markCy = height * 0.5;
  const markHalfW = isMobile ? 56 : 64;
  const markHalfH = isMobile ? 28 : 32;

  const inLeftLobe = koi.x < markCx;
  const crossLobe = Math.random() < (isMobile ? 0.16 : 0.22);
  const targetLeft = crossLobe ? !inLeftLobe : inLeftLobe;

  const lobePad = isMobile ? 16 : 24;
  const minX = targetLeft ? margin : markCx + markHalfW + lobePad;
  const maxX = targetLeft ? markCx - markHalfW - lobePad : width - margin;
  const spanX = Math.max(30, maxX - minX);

  let tx = minX + Math.random() * spanX;
  let ty = margin + Math.random() * Math.max(20, height - margin * 2);

  // Ensure meaningful travel leg (not right under the nose)
  for (let tries = 0; tries < 4; tries++) {
    const dist = Math.hypot(tx - koi.x, ty - koi.y);
    if (dist >= 90 && dist <= Math.max(240, width * 0.65)) break;
    tx = minX + Math.random() * spanX;
    ty = margin + Math.random() * Math.max(20, height - margin * 2);
  }

  const route: Vec2[] = [];
  const blocked = segmentIntersectsRect(
    koi.x,
    koi.y,
    tx,
    ty,
    markCx,
    markCy,
    markHalfW + 14,
    markHalfH + 18
  );

  if (blocked) {
    const side = koi.y < markCy ? -1 : 1;
    const viaY = clamp(
      markCy + side * (markHalfH + (isMobile ? 22 : 26)),
      margin,
      height - margin
    );
    const offset = markHalfW + (isMobile ? 28 : 42);
    const viaLeft = { x: Math.max(margin, markCx - offset), y: viaY };
    const viaRight = { x: Math.min(width - margin, markCx + offset), y: viaY };
    if (koi.x < markCx) {
      route.push(viaLeft, viaRight);
    } else {
      route.push(viaRight, viaLeft);
    }
  }

  route.push({ x: tx, y: ty });
  koi.waypoints = route;
  koi.legTimer = 11 + Math.random() * 6;
}

function buildRoster(width: number, height: number, isMobile: boolean): Koi[] {
  const spawns: Array<{
    variety: KoiVariety;
    nx: number;
    ny: number;
    angle: number;
    bias: number;
  }> = isMobile
    ? [
        { variety: "kohaku", nx: 0.2, ny: 0.3, angle: 0.18, bias: 0.12 },
        {
          variety: "tancho",
          nx: 0.8,
          ny: 0.72,
          angle: Math.PI + 0.22,
          bias: -0.14,
        },
      ]
    : width >= 680
      ? [
          { variety: "kohaku", nx: 0.18, ny: 0.3, angle: 0.2, bias: 0.12 },
          {
            variety: "tancho",
            nx: 0.82,
            ny: 0.68,
            angle: -Math.PI + 0.3,
            bias: -0.15,
          },
          { variety: "sumi", nx: 0.25, ny: 0.75, angle: -0.35, bias: 0.08 },
          {
            variety: "fry",
            nx: 0.76,
            ny: 0.24,
            angle: Math.PI - 0.25,
            bias: -0.09,
          },
        ]
      : [
          { variety: "kohaku", nx: 0.18, ny: 0.3, angle: 0.2, bias: 0.12 },
          {
            variety: "tancho",
            nx: 0.82,
            ny: 0.68,
            angle: -Math.PI + 0.3,
            bias: -0.15,
          },
          { variety: "sumi", nx: 0.25, ny: 0.75, angle: -0.35, bias: 0.08 },
        ];

  return spawns.map((s, idx) => {
    const base = VARIETY_SPECS[s.variety];
    const scale = isMobile ? 0.82 : 1;
    const length = base.length * scale;
    const jointCount = clamp(Math.round(length / 11), 4, 7);
    const segLen = length / (jointCount - 1);

    const trait: KoiTrait = {
      ...base,
      variety: s.variety,
      length,
      width: base.width * scale,
      jointCount,
      segLen,
      baseSpeed: base.baseSpeed * (isMobile ? 0.86 : 1),
      approachBias: s.bias,
    };

    const x = width * s.nx;
    const y = height * s.ny;

    const koi: Koi = {
      id: idx,
      trait,
      x,
      y,
      angle: s.angle,
      angVel: 0,
      ouBias: 0,
      speed: trait.baseSpeed,
      phase: idx * 1.9,
      joints: [],
      waypoints: [],
      legTimer: 0,
      fsm: "cruise",
      targetPelletId: null,
      commitUntil: 0,
      senseTimer: idx * 0.05,
      stateTimer: 0,
      burstTimer: 2.0 + idx * 1.2,
      burstActiveUntil: 0,
      satiety: 0,
      startleDelay: 0,
      startleAngle: null,
      ignoredPellets: new Map(),
    };

    rebuildSpine(koi);
    pickRoamWaypoints(koi, width, height, isMobile);
    return koi;
  });
}

function createLilyPads(isMobile: boolean): LilyPad[] {
  if (isMobile) {
    return [{ nx: 0.15, ny: 0.22, radius: 16, notchAngle: 0.9, phase: 0.4 }];
  }
  return [
    { nx: 0.12, ny: 0.24, radius: 21, notchAngle: 0.85, phase: 0.2 },
    { nx: 0.87, ny: 0.75, radius: 19, notchAngle: -2.1, phase: 1.7 },
    { nx: 0.81, ny: 0.21, radius: 14, notchAngle: 2.3, phase: 3.1 },
  ];
}

function createFireflies(
  width: number,
  height: number,
  isMobile: boolean,
  isNight: boolean
): Firefly[] {
  if (!isNight) return [];
  const count = isMobile ? 2 : 4;
  return Array.from({ length: count }, (_, i) => ({
    x: width * (0.15 + ((i * 0.23) % 0.7)),
    y: height * (0.2 + ((i * 0.31) % 0.6)),
    vx: (i % 2 === 0 ? 1 : -1) * 7,
    vy: (i % 3 === 0 ? 1 : -1) * 4,
    phase: i * 1.6,
  }));
}

function createPondState(width: number, height: number): PondState {
  const isMobile = width < 640;
  const isNight = isNightHour();

  return {
    width,
    height,
    cols: Math.max(1, Math.floor(width / CELL)),
    rows: Math.max(1, Math.floor(height / CELL)),
    isMobile,
    isNight,
    nextPelletId: 1,
    kois: buildRoster(width, height, isMobile),
    pads: createLilyPads(isMobile),
    ripples: [],
    pellets: [],
    fireflies: createFireflies(width, height, isMobile, isNight),
    ambientTime: 0,
    lastPelletAt: 0,
    lastInvestigateRippleAt: 0,
  };
}

function remapPondState(
  prev: PondState,
  nextW: number,
  nextH: number
): PondState {
  const nextMobile = nextW < 640;
  const wasWide = prev.width >= 680;
  const isWide = nextW >= 680;

  if (nextMobile !== prev.isMobile || wasWide !== isWide) {
    return createPondState(nextW, nextH);
  }

  const sx = nextW / Math.max(1, prev.width);
  const sy = nextH / Math.max(1, prev.height);

  for (const koi of prev.kois) {
    koi.x = clamp(koi.x * sx, 14, nextW - 14);
    koi.y = clamp(koi.y * sy, 14, nextH - 14);
    rebuildSpine(koi);
    for (const wp of koi.waypoints) {
      wp.x = clamp(wp.x * sx, 16, nextW - 16);
      wp.y = clamp(wp.y * sy, 16, nextH - 16);
    }
  }
  for (const p of prev.pellets) {
    p.x = clamp(p.x * sx, 14, nextW - 14);
    p.y = clamp(p.y * sy, 14, nextH - 14);
  }
  for (const r of prev.ripples) {
    r.x *= sx;
    r.y *= sy;
  }
  for (const f of prev.fireflies) {
    f.x = clamp(f.x * sx, 12, nextW - 12);
    f.y = clamp(f.y * sy, 12, nextH - 12);
  }

  prev.width = nextW;
  prev.height = nextH;
  prev.cols = Math.max(1, Math.floor(nextW / CELL));
  prev.rows = Math.max(1, Math.floor(nextH / CELL));
  return prev;
}

function createStaticStillState(width: number, height: number): PondState {
  const state = createPondState(width, height);
  state.ambientTime = 2.4;

  const stillPos: Array<{
    nx: number;
    ny: number;
    angle: number;
    phase: number;
    curl: number;
  }> = state.isMobile
    ? [
        { nx: 0.22, ny: 0.32, angle: -0.22, phase: 1.1, curl: 0.08 },
        {
          nx: 0.78,
          ny: 0.7,
          angle: Math.PI - 0.25,
          phase: 3.3,
          curl: -0.09,
        },
      ]
    : [
        { nx: 0.2, ny: 0.34, angle: -0.2, phase: 1.2, curl: 0.08 },
        {
          nx: 0.77,
          ny: 0.68,
          angle: Math.PI - 0.22,
          phase: 3.4,
          curl: -0.08,
        },
        { nx: 0.26, ny: 0.76, angle: 0.38, phase: 2.1, curl: -0.07 },
        {
          nx: 0.74,
          ny: 0.26,
          angle: Math.PI + 0.32,
          phase: 4.5,
          curl: 0.09,
        },
      ];

  state.kois.forEach((koi, idx) => {
    const pos = stillPos[idx];
    if (!pos) return;
    koi.x = width * pos.nx;
    koi.y = height * pos.ny;
    koi.angle = pos.angle;
    koi.phase = pos.phase;
    rebuildSpine(koi, pos.curl);
  });

  state.ripples = [
    {
      x: width * 0.21,
      y: height * 0.7,
      radius: 26,
      maxRadius: 64,
      speed: 28,
      strength: 0.75,
    },
  ];
  return state;
}

function spawnRipple(
  state: PondState,
  x: number,
  y: number,
  maxRadius: number,
  strength: number,
  speed = 38
): void {
  if (state.ripples.length >= 16) {
    state.ripples.shift();
  }
  state.ripples.push({ x, y, radius: 4, maxRadius, speed, strength });
}

function findPelletById(pellets: Pellet[], id: number | null): Pellet | null {
  if (id === null) return null;
  for (const p of pellets) {
    if (p.id === id) return p;
  }
  return null;
}

function findBestPellet(
  koi: Koi,
  pellets: Pellet[],
  nowSec: number
): Pellet | null {
  for (const [id, until] of koi.ignoredPellets) {
    if (nowSec >= until) koi.ignoredPellets.delete(id);
  }

  let best: Pellet | null = null;
  let bestDist = koi.trait.visionRadius;

  for (const p of pellets) {
    if (koi.ignoredPellets.has(p.id)) continue;
    const dist = Math.hypot(p.x - koi.x, p.y - koi.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  return best;
}

function tangentialBoundarySteer(
  koi: Koi,
  width: number,
  height: number,
  margin: number,
  desiredAngle: number
): number {
  const lookX = koi.x + Math.cos(koi.angle) * 32;
  const lookY = koi.y + Math.sin(koi.angle) * 32;

  let nx = 0;
  let ny = 0;
  if (lookX < margin) nx += 1;
  else if (lookX > width - margin) nx -= 1;
  if (lookY < margin) ny += 1;
  else if (lookY > height - margin) ny -= 1;

  if (nx === 0 && ny === 0) return desiredAngle;

  const t1 = Math.atan2(nx, -ny);
  const t2 = Math.atan2(-nx, ny);
  const tangent =
    Math.abs(wrapAngle(t1 - koi.angle)) < Math.abs(wrapAngle(t2 - koi.angle))
      ? t1
      : t2;
  const inward = Math.atan2(ny, nx);
  const blended = wrapAngle(tangent + wrapAngle(inward - tangent) * 0.38);
  return wrapAngle(desiredAngle + wrapAngle(blended - desiredAngle) * 0.78);
}

function signedRectKeepOutSteer(
  koi: Koi,
  markCx: number,
  markCy: number,
  halfW: number,
  halfH: number,
  desiredAngle: number,
  strengthScale: number
): number {
  const lx = koi.x + Math.cos(koi.angle) * 20;
  const ly = koi.y + Math.sin(koi.angle) * 20;

  const dx = lx - markCx;
  const dy = ly - markCy;
  const qx = Math.abs(dx) - halfW;
  const qy = Math.abs(dy) - halfH;

  if (qx >= 0 || qy >= 0) return desiredAngle;

  // Normal out of nearest rectangle face (never center-radial U-turn)
  let nx = 0;
  let ny = 0;
  if (qx > qy) {
    nx = dx >= 0 ? 1 : -1;
  } else {
    ny = dy >= 0 ? 1 : -1;
  }

  const t1 = Math.atan2(nx, -ny);
  const t2 = Math.atan2(-nx, ny);
  const tangent =
    Math.abs(wrapAngle(t1 - koi.angle)) < Math.abs(wrapAngle(t2 - koi.angle))
      ? t1
      : t2;
  const pen = Math.min(1, -Math.max(qx, qy) / 18);
  const outward = Math.atan2(ny, nx);
  const steer = wrapAngle(tangent + wrapAngle(outward - tangent) * 0.28);
  return wrapAngle(
    desiredAngle + wrapAngle(steer - desiredAngle) * pen * strengthScale
  );
}

function stepPond(state: PondState, dt: number): void {
  const { width, height, kois, pellets, ripples, fireflies } = state;
  const speedScale = state.isNight ? 0.82 : 1.0;
  state.ambientTime += dt * speedScale;
  const nowSec = state.ambientTime;

  for (let i = pellets.length - 1; i >= 0; i--) {
    const p = pellets[i];
    p.age += dt;
    p.x = clamp(p.x + p.vx * dt, 14, width - 14);
    p.y = clamp(p.y + p.vy * dt, 14, height - 14);
    if (p.age >= PELLET_LIFETIME) {
      pellets.splice(i, 1);
    }
  }

  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.radius += r.speed * dt;
    if (r.radius >= r.maxRadius) {
      ripples.splice(i, 1);
    }
  }

  for (const f of fireflies) {
    f.phase += dt * 2.2;
    f.x += (f.vx + Math.sin(f.phase) * 5) * dt;
    f.y += (f.vy + Math.cos(f.phase * 0.8) * 4) * dt;
    if (f.x < 12 || f.x > width - 12) f.vx *= -1;
    if (f.y < 12 || f.y > height - 12) f.vy *= -1;
    f.x = clamp(f.x, 12, width - 12);
    f.y = clamp(f.y, 12, height - 12);
  }

  const margin = state.isMobile ? 18 : 22;
  const markCx = width * 0.5;
  const markCy = height * 0.5;
  const markHalfW = state.isMobile ? 56 : 64;
  const markHalfH = state.isMobile ? 28 : 32;

  for (let idx = 0; idx < kois.length; idx++) {
    const koi = kois[idx];
    const tr = koi.trait;

    if (koi.satiety > 0) {
      koi.satiety = Math.max(0, koi.satiety * Math.exp(-dt / 3.5));
      if (koi.satiety < 0.05) koi.satiety = 0;
    }

    if (koi.startleAngle !== null) {
      koi.startleDelay -= dt;
      if (koi.startleDelay <= 0) {
        koi.angle = wrapAngle(
          koi.angle +
            clamp(
              wrapAngle(koi.startleAngle - koi.angle),
              -0.42 * tr.timidity,
              0.42 * tr.timidity
            )
        );
        koi.angVel = 0;
        koi.speed = tr.baseSpeed * (1.42 + tr.timidity * 0.3);
        koi.startleAngle = null;
      }
    }

    // Ornstein-Uhlenbeck gentle heading drift (zero periodic wagging)
    const ouDecay = Math.exp(-dt / 3.0);
    const ouNoise = (Math.random() - 0.5) * 2.0 * 0.25 * Math.sqrt(dt);
    koi.ouBias = clamp(koi.ouBias * ouDecay + ouNoise, -0.45, 0.45);

    let desiredAngle = wrapAngle(koi.angle + koi.ouBias);
    let targetSpeed = tr.baseSpeed * speedScale;
    let minSpeedFloor = tr.baseSpeed * 0.58;

    // Independent burst-and-coast & occasional unhurried hover
    koi.burstTimer -= dt;
    if (koi.burstTimer <= 0 && koi.fsm === "cruise") {
      if (Math.random() < 0.16) {
        koi.fsm = "dwell";
        koi.stateTimer = 1.1 + Math.random() * 1.4;
      } else {
        koi.burstActiveUntil = nowSec + 0.45 + Math.random() * 0.45;
      }
      koi.burstTimer = 2.4 + Math.random() * 2.8;
    }

    if (nowSec < koi.burstActiveUntil && koi.fsm === "cruise") {
      targetSpeed = tr.baseSpeed * 1.32 * speedScale;
    }

    // Per-fish staggered pellet sensing
    koi.senseTimer -= dt;
    if (koi.senseTimer <= 0 && koi.satiety < 0.55) {
      koi.senseTimer = tr.senseInterval + Math.random() * 0.06;
      const canRetarget = koi.fsm !== "feed" || nowSec >= koi.commitUntil;
      if (canRetarget) {
        const candidate = findBestPellet(koi, pellets, nowSec);
        if (candidate && candidate.id !== koi.targetPelletId) {
          if (Math.random() < tr.drive * (1 - koi.satiety * 0.85)) {
            koi.targetPelletId = candidate.id;
            koi.commitUntil = nowSec + 0.65 + Math.random() * 0.55;
            koi.fsm = "feed";
          } else {
            koi.ignoredPellets.set(
              candidate.id,
              nowSec + 1.6 + Math.random() * 2.4
            );
          }
        }
      }
    }

    // FSM execution
    if (koi.fsm === "feed") {
      const target = findPelletById(pellets, koi.targetPelletId);
      if (!target) {
        koi.targetPelletId = null;
        koi.fsm = "investigate";
        koi.stateTimer = 0.28 + Math.random() * 0.24;
        if (nowSec - state.lastInvestigateRippleAt > 0.45) {
          spawnRipple(state, koi.x, koi.y, 30, 0.4, 30);
          state.lastInvestigateRippleAt = nowSec;
        }
      } else {
        const dx = target.x - koi.x;
        const dy = target.y - koi.y;
        const dist = Math.hypot(dx, dy);
        desiredAngle = Math.atan2(dy, dx);
        if (dist < 55) {
          desiredAngle = wrapAngle(
            desiredAngle + tr.approachBias * (1 - dist / 55)
          );
        }
        targetSpeed = tr.baseSpeed * tr.chaseMult * speedScale;

        if (dist < 18) {
          const spliceIdx = pellets.findIndex((p) => p.id === target.id);
          if (spliceIdx !== -1) {
            pellets.splice(spliceIdx, 1);
          }
          spawnRipple(state, target.x, target.y, 58, 0.92, 44);
          koi.targetPelletId = null;
          koi.satiety = 1.0;
          koi.fsm = "satiated";
          koi.stateTimer = 1.1 + Math.random() * 0.8;
          pickRoamWaypoints(koi, width, height, state.isMobile);
        }
      }
    } else if (koi.fsm === "investigate") {
      // Decelerating coast on current heading (no oscillatory sway)
      koi.stateTimer -= dt;
      desiredAngle = koi.angle;
      targetSpeed = tr.baseSpeed * 0.72 * speedScale;
      if (koi.stateTimer <= 0) {
        koi.fsm = "cruise";
        pickRoamWaypoints(koi, width, height, state.isMobile);
      }
    } else if (koi.fsm === "satiated") {
      koi.stateTimer -= dt;
      targetSpeed = tr.baseSpeed * 0.74 * speedScale;
      if (koi.stateTimer <= 0) {
        koi.fsm = "cruise";
      }
    } else if (koi.fsm === "dwell") {
      koi.stateTimer -= dt;
      desiredAngle = koi.angle;
      targetSpeed = tr.baseSpeed * 0.24 * speedScale;
      minSpeedFloor = tr.baseSpeed * 0.18;
      if (koi.stateTimer <= 0) {
        koi.fsm = "cruise";
      }
    }

    // Roam waypoint steering during cruise/satiated
    if (koi.fsm === "cruise" || koi.fsm === "satiated") {
      koi.legTimer -= dt;
      if (koi.waypoints.length === 0 || koi.legTimer <= 0) {
        pickRoamWaypoints(koi, width, height, state.isMobile);
      }
      const wp = koi.waypoints[0];
      if (wp) {
        const dx = wp.x - koi.x;
        const dy = wp.y - koi.y;
        const dist = Math.hypot(dx, dy);
        const headingDot = dx * Math.cos(koi.angle) + dy * Math.sin(koi.angle);
        // Pass-through arrival prevents orbiting waypoints
        if (dist < 30 || (dist < 64 && headingDot < 0)) {
          koi.waypoints.shift();
          if (koi.waypoints.length === 0) {
            pickRoamWaypoints(koi, width, height, state.isMobile);
          }
        }
        const activeWp = koi.waypoints[0];
        if (activeWp) {
          const wpAngle = Math.atan2(activeWp.y - koi.y, activeWp.x - koi.x);
          desiredAngle = wrapAngle(wpAngle + koi.ouBias * 0.45);
        }
      }
    }

    // Nearest-neighbor-only soft separation using mid-spine body center
    const midJoint = koi.joints[koi.joints.length >> 1] ?? koi;
    let nearestDist = Infinity;
    let nearestKoi: Koi | null = null;
    let nearestMid: Vec2 | null = null;
    for (let otherIdx = 0; otherIdx < kois.length; otherIdx++) {
      if (otherIdx === idx) continue;
      const other = kois[otherIdx];
      const otherMid = other.joints[other.joints.length >> 1] ?? other;
      const d = Math.hypot(midJoint.x - otherMid.x, midJoint.y - otherMid.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestKoi = other;
        nearestMid = otherMid;
      }
    }
    if (nearestKoi && nearestMid && nearestDist > 0.1) {
      const hardCore = (tr.width + nearestKoi.trait.width) * 0.9;
      const softShell = (tr.width + nearestKoi.trait.width) * 1.6;
      if (nearestDist < softShell) {
        const away = Math.atan2(
          midJoint.y - nearestMid.y,
          midJoint.x - nearestMid.x
        );
        const strength =
          nearestDist < hardCore
            ? 1.0
            : (softShell - nearestDist) / (softShell - hardCore);
        const feedScale = koi.fsm === "feed" ? 0.5 : 1.0;
        const delta = clamp(
          wrapAngle(away - desiredAngle) * 0.25 * strength * feedScale,
          -0.22,
          0.22
        );
        desiredAngle = wrapAngle(desiredAngle + delta);
      }
    }

    // Signed-rect tangential keep-out around JD monogram (skipped during active feed)
    if (koi.fsm !== "feed") {
      desiredAngle = signedRectKeepOutSteer(
        koi,
        markCx,
        markCy,
        markHalfW + 8,
        markHalfH + 10,
        desiredAngle,
        state.isMobile ? 0.45 : 0.72
      );
    }

    desiredAngle = tangentialBoundarySteer(
      koi,
      width,
      height,
      margin,
      desiredAngle
    );

    // Speed-scaled angular cap: slow fish physically cannot spin in place
    const omegaMax = clamp(koi.speed / (0.55 * tr.length), 0.22, tr.omegaCap);
    const angleErr = wrapAngle(desiredAngle - koi.angle);
    const targetAngVel = clamp(angleErr * 2.4, -omegaMax, omegaMax);
    koi.angVel += (targetAngVel - koi.angVel) * Math.min(1, dt * 6.5);
    koi.angle = wrapAngle(koi.angle + koi.angVel * dt);

    koi.speed += (targetSpeed - koi.speed) * Math.min(1, dt * tr.accel);
    koi.speed = Math.max(minSpeedFloor, koi.speed);

    koi.x = clamp(koi.x + Math.cos(koi.angle) * koi.speed * dt, 10, width - 10);
    koi.y = clamp(
      koi.y + Math.sin(koi.angle) * koi.speed * dt,
      10,
      height - 10
    );
    koi.phase += dt * (2.4 + koi.speed * 0.14);

    updateSpineChain(koi, width, height);
  }
}

interface PreparedKoi {
  koi: Koi;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cumT: number[];
  segInvLen2: number[];
  segDx: number[];
  segDy: number[];
}

function prepareFrameKoi(koi: Koi): PreparedKoi {
  const { joints, trait } = koi;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const cumT: number[] = [0];
  const segInvLen2: number[] = [];
  const segDx: number[] = [];
  const segDy: number[] = [];
  let totalLen = 0;

  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    if (j.x < minX) minX = j.x;
    if (j.x > maxX) maxX = j.x;
    if (j.y < minY) minY = j.y;
    if (j.y > maxY) maxY = j.y;

    if (i > 0) {
      const prev = joints[i - 1];
      const dx = j.x - prev.x;
      const dy = j.y - prev.y;
      const len2 = dx * dx + dy * dy;
      const len = Math.sqrt(len2);
      totalLen += len;
      cumT.push(totalLen);
      segDx.push(dx);
      segDy.push(dy);
      segInvLen2.push(len2 > 1e-6 ? 1 / len2 : 0);
    }
  }

  const invTotal = totalLen > 1e-6 ? 1 / totalLen : 1;
  for (let i = 0; i < cumT.length; i++) {
    cumT[i] *= invTotal;
  }

  const pad = trait.width + trait.tailAmp + 4;
  return {
    koi,
    minX: minX - pad,
    maxX: maxX + pad,
    minY: minY - pad,
    maxY: maxY + pad,
    cumT,
    segInvLen2,
    segDx,
    segDy,
  };
}

function samplePreparedKoi(
  pk: PreparedKoi,
  px: number,
  py: number
): { intensity: number; accentIntensity: number } {
  const { koi, cumT, segInvLen2, segDx, segDy } = pk;
  const { joints, trait } = koi;

  let bestD2 = Infinity;
  let bestT = 0;
  let bestSigned = 0;

  for (let i = 0; i < segDx.length; i++) {
    const ax = joints[i].x;
    const ay = joints[i].y;
    const dx = segDx[i];
    const dy = segDy[i];
    const vx = px - ax;
    const vy = py - ay;

    const u = clamp((vx * dx + vy * dy) * segInvLen2[i], 0, 1);
    const rx = vx - u * dx;
    const ry = vy - u * dy;
    const d2 = rx * rx + ry * ry;

    if (d2 < bestD2) {
      bestD2 = d2;
      bestT = cumT[i] + u * (cumT[i + 1] - cumT[i]);
      const cross = dx * vy - dy * vx;
      bestSigned = cross >= 0 ? Math.sqrt(d2) : -Math.sqrt(d2);
    }
  }

  const t = bestT;
  const wave = t ** 1.6 * trait.tailAmp * Math.sin(koi.phase - trait.kWave * t);
  const dEff = bestSigned - wave;
  const distY = Math.abs(dEff);

  let radius: number;
  if (t < 0.25) {
    const headBase = trait.variety === "sumi" ? 0.56 : 0.44;
    radius = trait.width * (headBase + (t / 0.25) * (1 - headBase));
  } else if (t < 0.78) {
    radius = trait.width * (1.0 - ((t - 0.25) / 0.53) * 0.68);
  } else {
    const tailT = (t - 0.78) / 0.22;
    radius = trait.width * (0.32 + tailT * 0.35);
  }

  if (distY > radius + 2) {
    return { intensity: 0, accentIntensity: 0 };
  }

  const edge = clamp(1 - distY / (radius + 1.5), 0, 1);

  let accentIntensity = 0;
  if (trait.variety === "tancho") {
    const dt = (t - 0.18) * trait.length;
    const d2 = dt * dt + dEff * dEff;
    if (d2 < 85 && edge > 0.22) {
      accentIntensity = clamp(1 - Math.sqrt(d2) / 9.5, 0.25, 1);
    }
  } else if (trait.variety === "kohaku") {
    const d1 = Math.hypot((t - 0.29) * trait.length, dEff - 1.5);
    const d2 = Math.hypot((t - 0.59) * trait.length, dEff + 1.5);
    if ((d1 < 11.5 || d2 < 9.5) && edge > 0.18) {
      accentIntensity = clamp(1 - Math.min(d1 / 12, d2 / 10), 0.25, 1);
    }
  }

  return { intensity: edge, accentIntensity };
}

function renderPond(
  ctx: CanvasRenderingContext2D,
  state: PondState,
  palette: ThemePalette,
  fontReady: boolean,
  monoFont: string
): void {
  const { width, height, cols, rows, kois, pads, ripples, pellets, fireflies } =
    state;
  ctx.clearRect(0, 0, width, height);

  const buckets = Array.from({ length: ALPHA_BUCKETS }, () => new Path2D());
  const accentPath = new Path2D();
  const asciiQueue: Array<{
    x: number;
    y: number;
    glyph: string;
    alpha: number;
  }> = [];

  const offsetX = (width - cols * CELL) * 0.5 + CELL * 0.5;
  const offsetY = (height - rows * CELL) * 0.5 + CELL * 0.5;
  const t = state.ambientTime;
  const shimmerScale = state.isNight ? 0.55 : 1.0;
  const maxAscii = Math.max(4, Math.floor(cols * rows * 0.025));

  const framePads = pads.map((pad) => ({
    cx: pad.nx * width,
    cy: pad.ny * height + Math.sin(t * 0.9 + pad.phase) * 1.2,
    radius: pad.radius,
    rSq: pad.radius * pad.radius,
    notchAngle: pad.notchAngle,
  }));

  const frameRipples = ripples.map((rip) => ({
    x: rip.x,
    y: rip.y,
    radius: rip.radius,
    bound: rip.radius + 12,
    life: 1 - rip.radius / rip.maxRadius,
    strength: rip.strength,
  }));

  const frameKois = kois.map(prepareFrameKoi);

  for (let r = 0; r < rows; r++) {
    const py = offsetY + r * CELL;
    for (let c = 0; c < cols; c++) {
      const px = offsetX + c * CELL;

      const wave =
        Math.sin(px * 0.026 + t * 1.1) * Math.cos(py * 0.042 - t * 0.8);
      let alpha = BASE_ALPHA + Math.max(0, wave) * 0.042 * shimmerScale;
      let dotRadius = 1.0;

      for (const pad of framePads) {
        const dx = px - pad.cx;
        if (Math.abs(dx) > pad.radius) continue;
        const dy = py - pad.cy;
        if (Math.abs(dy) > pad.radius) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq <= pad.rSq) {
          const ang = wrapAngle(Math.atan2(dy, dx) - pad.notchAngle);
          if (Math.abs(ang) > 0.36) {
            const dist = Math.sqrt(dSq);
            const rim = dist > pad.radius - 4 ? 0.16 : 0.1;
            alpha = Math.max(alpha, rim);
            dotRadius = Math.max(dotRadius, 1.45);
          }
        }
      }

      let ripplePeak = 0;
      for (const rip of frameRipples) {
        const dx = px - rip.x;
        if (Math.abs(dx) > rip.bound) continue;
        const dy = py - rip.y;
        if (Math.abs(dy) > rip.bound) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const band = dist - rip.radius;
        if (Math.abs(band) < 12) {
          const crest = Math.exp(-(band * band) / 28) * rip.life * rip.strength;
          ripplePeak = Math.max(ripplePeak, crest);
          alpha = Math.max(
            alpha,
            Math.min(WATER_MAX_ALPHA, BASE_ALPHA + crest * 0.24)
          );
          dotRadius = Math.max(dotRadius, 1.0 + crest * 1.15);
        }
      }

      let koiHit = 0;
      let koiMaxAlpha = 0;
      let accentHit = 0;
      for (const pk of frameKois) {
        if (px < pk.minX || px > pk.maxX || py < pk.minY || py > pk.maxY) {
          continue;
        }
        const sample = samplePreparedKoi(pk, px, py);
        if (sample.intensity > koiHit) {
          koiHit = sample.intensity;
          koiMaxAlpha = pk.koi.trait.bodyAlphaMax;
        }
        if (sample.accentIntensity > accentHit) {
          accentHit = sample.accentIntensity;
        }
      }

      if (koiHit > 0.08) {
        alpha = Math.max(
          alpha,
          0.16 + koiHit * Math.max(0.18, koiMaxAlpha - 0.16)
        );
        dotRadius = Math.max(dotRadius, 1.35 + koiHit * 1.75);
      }

      if (accentHit > 0.2) {
        const spotRadius = Math.max(1.8, dotRadius + 0.25);
        accentPath.moveTo(px + spotRadius, py);
        accentPath.arc(px, py, spotRadius, 0, Math.PI * 2);
        continue;
      }

      if (
        fontReady &&
        koiHit <= 0.08 &&
        ripplePeak > 0.42 &&
        asciiQueue.length < maxAscii &&
        hash2D(c, r) > 0.62
      ) {
        const glyph = ripplePeak > 0.66 ? "≈" : "~";
        asciiQueue.push({
          x: px,
          y: py,
          glyph,
          alpha: clamp(0.18 + ripplePeak * 0.22, 0.18, 0.4),
        });
        continue;
      }

      const norm = clamp(
        (alpha - BASE_ALPHA) / (KOI_ALPHA_CEIL - BASE_ALPHA),
        0,
        0.999
      );
      const bucketIdx = Math.floor(norm * ALPHA_BUCKETS);
      buckets[bucketIdx].moveTo(px + dotRadius, py);
      buckets[bucketIdx].arc(px, py, dotRadius, 0, Math.PI * 2);
    }
  }

  ctx.fillStyle = palette.ink;
  for (let i = 0; i < ALPHA_BUCKETS; i++) {
    ctx.globalAlpha =
      BASE_ALPHA + (i / (ALPHA_BUCKETS - 1)) * (KOI_ALPHA_CEIL - BASE_ALPHA);
    ctx.fill(buckets[i]);
  }

  ctx.globalAlpha = palette.isDark ? 0.76 : 0.72;
  ctx.fillStyle = palette.accent;
  ctx.fill(accentPath);

  ctx.fillStyle = palette.ink;
  if (fontReady) {
    ctx.font = `11px ${monoFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const item of asciiQueue) {
      ctx.globalAlpha = item.alpha;
      ctx.fillText(item.glyph, Math.round(item.x), Math.round(item.y));
    }

    for (const p of pellets) {
      const life = 1 - p.age / PELLET_LIFETIME;
      ctx.globalAlpha = clamp(0.18 + life * 0.34, 0.16, 0.52);
      ctx.fillText(
        life > 0.35 ? "•" : "·",
        Math.round(p.x),
        Math.round(p.y + (1 - life) * 1.5)
      );
    }

    if (palette.isDark) {
      for (const f of fireflies) {
        const pulse = 0.22 + 0.3 * (0.5 + 0.5 * Math.sin(f.phase * 1.7));
        ctx.globalAlpha = pulse;
        ctx.fillText(
          pulse > 0.42 ? "*" : "°",
          Math.round(f.x),
          Math.round(f.y)
        );
      }
    }
  } else {
    for (const p of pellets) {
      const life = 1 - p.age / PELLET_LIFETIME;
      ctx.globalAlpha = clamp(0.18 + life * 0.34, 0.16, 0.52);
      ctx.beginPath();
      ctx.arc(
        p.x,
        p.y + (1 - life) * 1.5,
        life > 0.35 ? 2.1 : 1.4,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
}

export function AsciiKoiPond({ paused = false }: { paused?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const hintRef = useRef<HTMLSpanElement>(null);
  const bloomHintRef = useRef<HTMLSpanElement>(null);

  const isInViewport = useIsInViewport(containerRef);
  const prefersReducedMotion = useMediaQuery(
    "(prefers-reduced-motion: reduce)"
  );
  const isCoarsePointer = useMediaQuery("(pointer: coarse)");

  const isInViewportRef = useRef(isInViewport);
  useEffect(() => {
    isInViewportRef.current = isInViewport;
  }, [isInViewport]);

  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      if (hintRef.current) {
        hintRef.current.style.opacity = "0";
      }
      if (bloomHintRef.current) {
        bloomHintRef.current.style.opacity = "0";
      }
    }
  }, [paused]);

  useEffect(() => {
    const hint = hintRef.current;
    if (!hint || prefersReducedMotion || readHintSeen()) return;

    const showFrame = window.requestAnimationFrame(() => {
      hint.style.opacity = "1";
    });

    const timer = window.setTimeout(() => {
      hint.style.opacity = "0";
      markHintSeen();
    }, 2400);

    return () => {
      window.cancelAnimationFrame(showFrame);
      window.clearTimeout(timer);
    };
  }, [prefersReducedMotion]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const probe = probeRef.current;
    const parent = container?.parentElement;
    if (!container || !canvas || !probe || !parent) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;
    let resizeTimer = 0;
    let bloomHintTimer = 0;
    let lastFrameTime = 0;
    let feedCount = 0;
    let dprQuery: MediaQueryList | null = null;

    let palette = readThemePalette(probe);
    const monoFont = getComputedStyle(probe).fontFamily || "monospace";
    let fontReady = false;

    const rect = parent.getBoundingClientRect();
    let width = Math.max(1, Math.floor(rect.width));
    let height = Math.max(1, Math.floor(rect.height));
    let state = prefersReducedMotion
      ? createStaticStillState(width, height)
      : createPondState(width, height);

    const syncCanvasSize = () => {
      const bounds = parent.getBoundingClientRect();
      const nextW = Math.max(1, Math.floor(bounds.width));
      const nextH = Math.max(1, Math.floor(bounds.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const sizeChanged = nextW !== width || nextH !== height;
      width = nextW;
      height = nextH;

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(
        canvas.width / width,
        0,
        0,
        canvas.height / height,
        0,
        0
      );

      if (sizeChanged) {
        state = prefersReducedMotion
          ? createStaticStillState(width, height)
          : remapPondState(state, width, height);
      }

      renderPond(ctx, state, palette, fontReady, monoFont);
    };

    syncCanvasSize();

    document.fonts
      .load(`11px ${monoFont}`)
      .then(() => {
        if (disposed) return;
        fontReady = true;
        renderPond(ctx, state, palette, fontReady, monoFont);
      })
      .catch(() => {
        // Fallback dot pellets render if font load rejects
      });

    const themeObserver = new MutationObserver(() => {
      palette = readThemePalette(probe);
      renderPond(ctx, state, palette, fontReady, monoFont);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const resizeObserver = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (!disposed) syncCanvasSize();
      }, 90);
    });
    resizeObserver.observe(parent);

    const bindDprWatcher = () => {
      dprQuery?.removeEventListener("change", onDprChange);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      dprQuery = window.matchMedia(`(resolution: ${dpr}dppx)`);
      dprQuery.addEventListener("change", onDprChange);
    };
    const onDprChange = () => {
      syncCanvasSize();
      bindDprWatcher();
    };
    bindDprWatcher();

    let downX = 0;
    let downY = 0;
    let downTime = 0;
    let downPointerId: number | null = null;
    let lastMoveX = 0;
    let lastMoveY = 0;
    let lastMoveTime = 0;
    let lastWakeAt = 0;
    let lastStartleAt = 0;

    const dismissHint = () => {
      if (hintRef.current) {
        hintRef.current.style.opacity = "0";
      }
      markHintSeen();
    };

    const dropPelletCluster = (clientX: number, clientY: number) => {
      if (prefersReducedMotion) return;
      const bounds = parent.getBoundingClientRect();
      const rawX = clamp(clientX - bounds.left, 8, width - 8);
      const rawY = clamp(clientY - bounds.top, 8, height - 8);
      const swimMargin = (state.isMobile ? 18 : 22) + 8;

      const now = performance.now();
      let spawnedPellets = false;
      if (now - state.lastPelletAt >= PELLET_COOLDOWN_MS) {
        const crumbCount = 3;
        const baseAngle = Math.random() * Math.PI * 2;
        for (let i = 0; i < crumbCount; i++) {
          if (state.pellets.length >= MAX_PELLETS) {
            state.pellets.shift();
          }
          const ang = baseAngle + i * ((Math.PI * 2) / crumbCount);
          const dist = i === 0 ? 4 : 14 + Math.random() * 7;
          const px = clamp(
            rawX + Math.cos(ang) * dist,
            swimMargin,
            Math.max(swimMargin, width - swimMargin)
          );
          const py = clamp(
            rawY + Math.sin(ang) * dist,
            swimMargin,
            Math.max(swimMargin, height - swimMargin)
          );
          state.pellets.push({
            id: state.nextPelletId++,
            x: px,
            y: py,
            vx: (Math.random() - 0.5) * 3.2,
            vy: 0.4 + Math.random() * 0.8,
            age: i * 0.35,
          });
        }
        state.lastPelletAt = now;
        spawnedPellets = true;
      }

      spawnRipple(state, rawX, rawY, 68, 1.0, 46);
      dismissHint();

      if (spawnedPellets) {
        feedCount += 1;
        if (
          feedCount === BLOOM_HINT_FEED_THRESHOLD &&
          !pausedRef.current &&
          !readHintSeen(BLOOM_HINT_STORAGE_KEY) &&
          bloomHintRef.current
        ) {
          const bloomEl = bloomHintRef.current;
          bloomEl.style.opacity = "1";
          markHintSeen(BLOOM_HINT_STORAGE_KEY);
          window.clearTimeout(bloomHintTimer);
          bloomHintTimer = window.setTimeout(() => {
            bloomEl.style.opacity = "0";
          }, 2800);
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
      downPointerId = e.pointerId;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (downPointerId !== e.pointerId) return;
      downPointerId = null;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const elapsed = performance.now() - downTime;
      if (dist < 8 && elapsed < 300) {
        dropPelletCluster(e.clientX, e.clientY);
      }
    };

    const onPointerCancel = () => {
      downPointerId = null;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion || e.pointerType === "touch") return;
      const now = performance.now();
      const bounds = parent.getBoundingClientRect();
      const x = e.clientX - bounds.left;
      const y = e.clientY - bounds.top;

      if (lastMoveTime > 0) {
        const dtSec = Math.max(0.008, (now - lastMoveTime) / 1000);
        const speed = Math.hypot(x - lastMoveX, y - lastMoveY) / dtSec;

        if (now - lastWakeAt > 120 && speed > 65) {
          spawnRipple(state, x, y, 42, 0.5, 34);
          lastWakeAt = now;
        }

        if (speed > 460 && now - lastStartleAt > STARTLE_COOLDOWN_MS) {
          let queued = false;
          for (const koi of state.kois) {
            const d = Math.hypot(koi.x - x, koi.y - y);
            if (d < 90 * koi.trait.timidity) {
              koi.startleAngle = Math.atan2(koi.y - y, koi.x - x);
              koi.startleDelay = 0.04 + Math.random() * 0.18;
              queued = true;
            }
          }
          if (queued) {
            lastStartleAt = now;
          }
        }
      }

      lastMoveX = x;
      lastMoveY = y;
      lastMoveTime = now;
    };

    parent.addEventListener("pointerdown", onPointerDown, { passive: true });
    parent.addEventListener("pointerup", onPointerUp, { passive: true });
    parent.addEventListener("pointercancel", onPointerCancel, {
      passive: true,
    });
    parent.addEventListener("pointermove", onPointerMove, { passive: true });

    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);

      if (
        pausedRef.current ||
        prefersReducedMotion ||
        document.visibilityState === "hidden" ||
        !isInViewportRef.current
      ) {
        lastFrameTime = now;
        return;
      }

      if (lastFrameTime === 0) {
        lastFrameTime = now;
        return;
      }

      const elapsedMs = now - lastFrameTime;
      if (elapsedMs < FRAME_MS) return;

      lastFrameTime = now - (elapsedMs % FRAME_MS);
      const dt = Math.min(elapsedMs / 1000, MAX_DT);

      stepPond(state, dt);
      renderPond(ctx, state, palette, fontReady, monoFont);
    };

    if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        lastFrameTime = performance.now();
        const nextNight = isNightHour();
        if (nextNight !== state.isNight) {
          state.isNight = nextNight;
          state.fireflies = createFireflies(
            state.width,
            state.height,
            state.isMobile,
            nextNight
          );
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(resizeTimer);
      window.clearTimeout(bloomHintTimer);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      dprQuery?.removeEventListener("change", onDprChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      parent.removeEventListener("pointerdown", onPointerDown);
      parent.removeEventListener("pointerup", onPointerUp);
      parent.removeEventListener("pointercancel", onPointerCancel);
      parent.removeEventListener("pointermove", onPointerMove);
    };
  }, [prefersReducedMotion]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      <canvas ref={canvasRef} className="block size-full" />
      <span ref={probeRef} className="invisible absolute font-mono text-xs" />
      <span
        ref={hintRef}
        className="pointer-events-none absolute right-2.5 bottom-2 font-mono text-[10px] tracking-tight text-muted-foreground/70 opacity-0 transition-opacity duration-500"
      >
        {isCoarsePointer ? "tap to feed" : "click to feed"}
      </span>
      <span
        ref={bloomHintRef}
        className="pointer-events-none absolute right-2.5 bottom-2 font-mono text-[10px] tracking-tight text-muted-foreground/70 opacity-0 transition-opacity duration-500"
      >
        {isCoarsePointer ? "double-tap the mark" : "double-click the mark"}
      </span>
    </div>
  );
}
