// Spring physics, rubber-band press controller, materials, and CSS color decoding ported from rust-glass.

export type RgbaTuple = readonly [number, number, number, number];

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export interface SpringState {
  value: number;
  velocity: number;
  started: boolean;
}

export function createSpring(initial?: number): SpringState {
  return initial === undefined
    ? { value: 0, velocity: 0, started: false }
    : { value: initial, velocity: 0, started: true };
}

export function stepSpringState(
  s: SpringState,
  target: number,
  response: number,
  damping: number,
  dt: number,
  precision = 0.002
): boolean {
  if (!s.started) {
    s.value = target;
    s.velocity = 0;
    s.started = true;
    return false;
  }
  const w = (Math.PI * 2) / Math.max(response, 0.01);
  const z = clamp(damping, 0.05, 1);
  const x0 = s.value - target;
  const v0 = s.velocity;
  let x: number;
  let v: number;
  let reach: number;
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
  s.value = target + x;
  s.velocity = v;
  if (reach < precision) {
    s.value = target;
    s.velocity = 0;
    return false;
  }
  return true;
}

function rubberBand(distance: number, limit: number): number {
  const a = Math.abs(distance) * 0.55;
  return Math.sign(distance) * (1 - 1 / (a / limit + 1)) * limit;
}

export interface PressStepResult {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  amount: number;
  bend: number;
  glowX: number;
  glowY: number;
  glowAlpha: number;
  moving: boolean;
}

export class PressController {
  private press = createSpring();
  private pullX = createSpring();
  private pullY = createSpring();
  private glow = createSpring();
  private glowAtX = 0;
  private glowAtY = 0;
  private wasHeld = false;
  private pressOriginX = 0;
  private pressOriginY = 0;
  private pullOriginSet = false;

  step(opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    held: boolean;
    hovered: boolean;
    pointer?: readonly [number, number] | null;
    dt: number;
    strength?: number;
    pull?: boolean;
  }): PressStepResult {
    const dt = clamp(opts.dt, 1 / 240, 0.05);
    const strength = opts.strength ?? 1;
    const allowPull = opts.pull !== false;
    const cx = opts.x + opts.width * 0.5;
    const cy = opts.y + opts.height * 0.5;
    const ptr = opts.pointer ?? null;

    const justPressed = opts.held && !this.wasHeld;
    this.wasHeld = opts.held;
    if (justPressed) {
      this.pressOriginX = ptr ? ptr[0] : cx;
      this.pressOriginY = ptr ? ptr[1] : cy;
      this.pullOriginSet = ptr !== null;
    } else if (opts.held && !this.pullOriginSet && ptr) {
      this.pressOriginX = ptr[0];
      this.pressOriginY = ptr[1];
      this.pullOriginSet = true;
    } else if (!opts.held) {
      this.pullOriginSet = false;
    }

    let pullGoalX = 0;
    let pullGoalY = 0;
    if (opts.held && allowPull && strength > 0 && ptr) {
      const lim = clamp(opts.height * 0.42, 8, 18);
      pullGoalX = rubberBand(ptr[0] - this.pressOriginX, lim);
      pullGoalY = rubberBand(ptr[1] - this.pressOriginY, lim);
    }

    const inside = opts.held && opts.hovered;
    const pressTarget = opts.held ? (inside ? 1 : 0.55) : 0;
    const s1 = stepSpringState(
      this.press,
      pressTarget,
      opts.held ? 0.24 : 0.4,
      opts.held ? 0.78 : 0.8,
      dt
    );
    const pullResp = opts.held ? 0.16 : 0.42;
    const s2 = stepSpringState(this.pullX, pullGoalX, pullResp, 0.62, dt);
    const s3 = stepSpringState(this.pullY, pullGoalY, pullResp, 0.62, dt);

    if (opts.held && ptr) {
      if (justPressed || this.glow.value < 0.05) {
        this.glowAtX = ptr[0] - cx;
        this.glowAtY = ptr[1] - cy;
      } else {
        const hw = opts.width * 0.5;
        const hh = opts.height * 0.5;
        const tx = clamp(ptr[0] - cx, -hw, hw);
        const ty = clamp(ptr[1] - cy, -hh, hh);
        this.glowAtX = lerp(this.glowAtX, tx, 0.25);
        this.glowAtY = lerp(this.glowAtY, ty, 0.25);
      }
    }
    const glowing = stepSpringState(
      this.glow,
      opts.held ? 1 : 0,
      opts.held ? 0.16 : 0.55,
      1,
      dt
    );

    const growCap = allowPull ? 7 : 2.5;
    const growRate = allowPull ? 0.16 : 0.06;
    const grow =
      Math.min(opts.height * growRate, growCap) * this.press.value * strength;
    const px = allowPull ? this.pullX.value * strength : 0;
    const py = allowPull ? this.pullY.value * strength : 0;
    const stretchX = Math.abs(px) * 0.55 - Math.abs(py) * 0.22;
    const stretchY = Math.abs(py) * 0.55 - Math.abs(px) * 0.22;

    const moving = s1 || s2 || s3 || glowing;
    const drawW =
      moving || opts.held
        ? Math.max(4, opts.width + grow + stretchX)
        : opts.width;
    const drawH =
      moving || opts.held
        ? Math.max(4, opts.height + grow + stretchY)
        : opts.height;
    const drawCx = moving || opts.held ? cx + px * 0.5 : cx;
    const drawCy = moving || opts.held ? cy + py * 0.5 : cy;

    let glowX = -1;
    let glowY = -1;
    let glowAlpha = 0;
    if (this.glow.value > 0.003 && strength > 0) {
      const k = drawW / Math.max(opts.width, 1);
      glowX = drawCx + this.glowAtX * k;
      glowY = drawCy + this.glowAtY * k;
      glowAlpha = clamp(this.glow.value, 0, 1);
    }

    return {
      x: drawCx - drawW * 0.5,
      y: drawCy - drawH * 0.5,
      width: drawW,
      height: drawH,
      scale: 1 + (Math.max(grow, 0) / Math.max(opts.height, 1)) * 0.45,
      amount: this.press.value,
      bend: px * 0.018,
      glowX,
      glowY,
      glowAlpha,
      moving,
    };
  }

  destroy() {
    // Pure JS controller; no native handle to free.
  }
}

export interface GlassMaterialPreset {
  refraction: number;
  depth: number;
  outerRefraction: number;
  outerDepth: number;
  pinch: number;
  pinchWidth: number;
  sideways: number;
  dispersion: number;
  cornerDispersion: number;
  blur: number;
  magnify: number;
  lightRange: readonly [number, number];
  darkRange: readonly [number, number];
  saturation: number;
  rim: number;
  rimWidth: number;
  rimBase: number;
  darkEdge: number;
  lightSpill: number;
  innerGlow: number;
  innerShadow: number;
  shadow: number;
  shadowRadius: number;
  shadowY: number;
  shadowTint: number;
  tint: RgbaTuple | null;
  tintFollow: number;
}

export const MATERIAL_REGULAR: GlassMaterialPreset = {
  refraction: 17,
  depth: 13,
  outerRefraction: 3,
  outerDepth: 4,
  pinch: 0,
  pinchWidth: 20,
  sideways: 0,
  dispersion: 0.1,
  cornerDispersion: 0,
  blur: 4.2,
  magnify: 1,
  lightRange: [0.62, 1],
  darkRange: [0.06, 0.52],
  saturation: 1.45,
  rim: 0.75,
  rimWidth: 0.8,
  rimBase: 0.34,
  darkEdge: 0.22,
  lightSpill: 0.18,
  innerGlow: 0.16,
  innerShadow: 0.05,
  shadow: 0.16,
  shadowRadius: 16,
  shadowY: 6,
  shadowTint: 0.35,
  tint: null,
  tintFollow: 1,
};

export const MATERIAL_CLEAR: GlassMaterialPreset = {
  ...MATERIAL_REGULAR,
  refraction: 24,
  depth: 18,
  outerRefraction: 4,
  outerDepth: 4,
  dispersion: 0.2,
  blur: 0.5,
  lightRange: [0.1, 1],
  darkRange: [0.04, 0.92],
  saturation: 1.25,
  rim: 0.85,
  innerGlow: 0.12,
  innerShadow: 0.07,
};

export function tintedMaterial(
  base: GlassMaterialPreset,
  tint: RgbaTuple
): GlassMaterialPreset {
  return {
    ...base,
    tint,
    innerGlow: 0.15,
    rim: 0.8,
    shadowTint: 0.7,
  };
}

export function resolveCorner(
  radius: number | "capsule",
  w: number,
  h: number
): [number, number, number] {
  const half = Math.min(w, h) * 0.5;
  if (radius === "capsule") {
    const rx = Math.min(half * 1.16, w * 0.5);
    const ry = Math.min(half * 1.16, h * 0.5);
    const k =
      clamp(Math.max(w, h) / Math.max(Math.min(w, h), 0.1) - 1, 0, 0.3) / 0.3;
    return [lerp(half, rx, k), lerp(half, ry, k), lerp(2, 2.18, k)];
  }
  const want = radius * 1.35;
  const room = Math.max(half - radius, 0) / Math.max(want - radius, 0.01);
  const k = clamp(room, 0, 1);
  const r = Math.max(lerp(Math.min(radius, half), want, k), 0.01);
  return [r, r, lerp(2, 2.83, k)];
}

export interface AdaptState {
  mean: number;
  dev: number;
  known: boolean;
  isDark: boolean;
  lastThemeDark: boolean;
  dark: SpringState;
  boost: SpringState;
  initDone: boolean;
}

export function createAdapt(): AdaptState {
  return {
    mean: 0,
    dev: 0,
    known: false,
    isDark: false,
    lastThemeDark: false,
    dark: createSpring(),
    boost: createSpring(),
    initDone: false,
  };
}

export function stepAdapt(
  a: AdaptState,
  adaptive: boolean,
  darkTheme: boolean,
  dt: number
): [number, number, boolean] {
  if (!a.initDone || a.lastThemeDark !== darkTheme) {
    a.initDone = true;
    a.lastThemeDark = darkTheme;
    a.known = false;
    a.isDark = darkTheme;
    a.mean = darkTheme ? 0.1 : 0.9;
    a.dark = createSpring(darkTheme ? 1 : 0);
  }
  if (!adaptive) {
    a.isDark = darkTheme;
  } else if (a.known) {
    const toDark = darkTheme ? 0.62 : 0.3;
    const toLight = darkTheme ? 0.78 : 0.44;
    if (a.isDark && a.mean > toLight) {
      a.isDark = false;
    } else if (!a.isDark && a.mean < toDark) {
      a.isDark = true;
    }
  }
  const m1 = stepSpringState(a.dark, a.isDark ? 1 : 0, 0.32, 1, dt);
  const m2 = stepSpringState(a.boost, Math.min(a.dev * 4, 1), 0.4, 1, dt);
  return [clamp(a.dark.value, 0, 1), clamp(a.boost.value, 0, 1), m1 || m2];
}

export const DEFAULT_LIGHT_DIR: readonly [number, number] = [-0.55, -0.835];

export interface LightTracker {
  x: number;
  y: number;
  mix: number;
}

export function createLightTracker(): LightTracker {
  return { x: DEFAULT_LIGHT_DIR[0], y: DEFAULT_LIGHT_DIR[1], mix: 0 };
}

/**
 * Smoothly tracks cursor direction and lean weight (onemorethink.dev cursor rim
 * model: steady studio light with a damped 45% rim lean toward the cursor).
 */
export function stepLightTracker(
  state: LightTracker,
  centerX: number,
  centerY: number,
  cursorX: number,
  cursorY: number,
  active: boolean,
  dt: number,
  reachPx = 720
): boolean {
  let tx = state.x;
  let ty = state.y;
  let tMix = 0;

  if (active) {
    const dx = cursorX - centerX;
    const dy = cursorY - centerY;
    const dist = Math.hypot(dx, dy);
    if (dist < reachPx) {
      const u = clamp(1 - dist / reachPx, 0, 1);
      tMix = u * u * (3 - 2 * u);
      if (dist > 0.5) {
        const soft = Math.hypot(dx, dy, 28);
        const nx = dx / soft;
        const ny = dy / soft;
        const nlen = Math.hypot(nx, ny);
        if (nlen > 1e-4) {
          tx = nx / nlen;
          ty = ny / nlen;
        }
      }
    }
  }

  const cdt = clamp(dt, 1 / 240, 0.05);
  const dirAlpha = 1 - Math.exp(-cdt * 10);
  const mixAlpha = 1 - Math.exp(-cdt * (tMix > state.mix ? 9 : 6));
  state.x += (tx - state.x) * dirAlpha;
  state.y += (ty - state.y) * dirAlpha;
  const len = Math.hypot(state.x, state.y) || 1;
  state.x /= len;
  state.y /= len;
  state.mix += (tMix - state.mix) * mixAlpha;

  const dirDiff = Math.hypot(tx - state.x, ty - state.y);
  const mixDiff = Math.abs(tMix - state.mix);
  if (dirDiff < 0.002 && mixDiff < 0.003) {
    state.x = tx;
    state.y = ty;
    state.mix = tMix;
    return false;
  }
  return true;
}

let probeCtx: CanvasRenderingContext2D | null = null;
const colorCache = new Map<string, [number, number, number, number]>();

function getProbeCtx(): CanvasRenderingContext2D | null {
  if (probeCtx) return probeCtx;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 1;
  probeCtx = c.getContext("2d", { willReadFrequently: true });
  return probeCtx;
}

export function parseCssColorRgba(
  cssColor: string | null | undefined
): [number, number, number, number] | null {
  if (!cssColor) return null;
  const raw = cssColor.trim();
  if (!raw || raw === "transparent" || raw === "none") return null;
  const hit = colorCache.get(raw);
  if (hit) return hit;

  const rgbaMatch =
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?\s*\)$/i.exec(
      raw
    );
  if (rgbaMatch) {
    const aRaw = rgbaMatch[4];
    const a = aRaw
      ? aRaw.endsWith("%")
        ? parseFloat(aRaw) / 100
        : parseFloat(aRaw)
      : 1;
    if (a <= 0.001) return null;
    const val: [number, number, number, number] = [
      clamp(Number(rgbaMatch[1]) / 255, 0, 1),
      clamp(Number(rgbaMatch[2]) / 255, 0, 1),
      clamp(Number(rgbaMatch[3]) / 255, 0, 1),
      clamp(a, 0, 1),
    ];
    colorCache.set(raw, val);
    return val;
  }

  const ctx = getProbeCtx();
  if (!ctx) return null;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "rgba(0,0,0,0)";
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const px = ctx.getImageData(0, 0, 1, 1).data;
  if (px[3] === 0) return null;
  const val: [number, number, number, number] = [
    px[0] / 255,
    px[1] / 255,
    px[2] / 255,
    px[3] / 255,
  ];
  if (colorCache.size > 256) colorCache.clear();
  colorCache.set(raw, val);
  return val;
}
