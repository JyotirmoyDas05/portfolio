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

export function rubberBand(distance: number, limit: number): number {
  const a = Math.abs(distance) * 0.55;
  return Math.sign(distance) * (1 - 1 / (a / limit + 1)) * limit;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface SpringTuning {
  response: number;
  damping: number;
}

export interface ThumbFlex {
  chase: SpringTuning;
  amount: number;
  at: number;
  width: number;
  settle: SpringTuning;
}

export interface ThumbFrame {
  width: number;
  height: number;
  baseW: number;
  baseH: number;
  lift: number;
  bend: number;
  atRest: boolean;
}

export const THUMB_FLEX: ThumbFlex = {
  chase: { response: 0.628, damping: 0.5 },
  amount: 0.159,
  at: 2.4,
  width: 1,
  settle: { response: 0.36, damping: 0.76 },
};

export function liquidFlex(base: ThumbFlex, liquidity: number): ThumbFlex {
  const l = clamp(liquidity, 0, 1);
  let amount: number;
  let response: number;
  let damping: number;
  if (l <= 0.5) {
    const t = l / 0.5;
    amount = base.amount * t;
    response = lerp(0.25, base.chase.response, t);
    damping = lerp(1, base.chase.damping, t);
  } else {
    const t = (l - 0.5) / 0.5;
    amount = base.amount * (1 + 0.6 * t);
    response = base.chase.response * (1 + 1.4 * t);
    damping = base.chase.damping * (1 - 0.35 * t);
  }
  return { ...base, chase: { response, damping }, amount };
}

/** Port of rust-glass Thumb: opaque knob lifting into an acceleration-stretching lens. */
export class ThumbController {
  readonly pos = createSpring();
  readonly lift = createSpring(0);
  readonly chase = createSpring(0);

  reset(position: number) {
    this.pos.value = position;
    this.pos.velocity = 0;
    this.pos.started = true;
    this.lift.value = 0;
    this.lift.velocity = 0;
    this.lift.started = true;
    this.chase.value = 0;
    this.chase.velocity = 0;
    this.chase.started = true;
  }

  step(opts: {
    target: number;
    follow: SpringTuning;
    raised: boolean;
    restW: number;
    restH: number;
    liftedW: number;
    liftedH: number;
    dt: number;
    liquidity?: number;
    reduceMotion?: boolean;
    flex?: ThumbFlex;
  }): ThumbFrame {
    const dt = clamp(opts.dt, 1 / 240, 0.05);
    const baseFlex = opts.flex ?? THUMB_FLEX;
    const k = clamp(opts.restH / 24, 1, 3);
    const flex = liquidFlex(
      { ...baseFlex, at: baseFlex.at * k },
      opts.liquidity ?? 0.5
    );

    const follow: SpringTuning = opts.reduceMotion
      ? { response: 0.12, damping: 1 }
      : opts.follow;

    let moving = stepSpringState(
      this.pos,
      opts.target,
      follow.response,
      follow.damping,
      dt,
      0.01
    );

    const far = Math.abs(this.pos.value - opts.target) > opts.restW * 0.18;
    const up = opts.raised || (far && this.lift.value > 0.3);
    const liftTuning: SpringTuning = opts.reduceMotion
      ? { response: 0.12, damping: 1 }
      : up
        ? { response: 0.27, damping: 0.72 }
        : flex.settle;
    moving =
      stepSpringState(
        this.lift,
        up ? 1 : 0,
        liftTuning.response,
        liftTuning.damping,
        dt,
        0.002
      ) || moving;

    const liftVal = Math.max(0, this.lift.value);
    const baseW = lerp(opts.restW, opts.liftedW, liftVal);
    const baseH = lerp(opts.restH, opts.liftedH, liftVal);

    const stretch =
      ((Math.max(baseW, baseH) * flex.amount) / (flex.at * 1000)) *
      (0.2 + 0.8 * Math.min(liftVal, 1));
    const rate = (Math.PI * 2) / Math.max(flex.chase.response, 0.01);
    const precision = 0.01 / Math.max(stretch * rate, 1e-6);
    moving =
      stepSpringState(
        this.chase,
        this.pos.velocity,
        flex.chase.response,
        flex.chase.damping,
        dt,
        precision
      ) || moving;

    const u = this.chase.velocity / 1000;
    const s = opts.reduceMotion ? 0 : flex.amount * Math.tanh(u / flex.at);
    const w = 1 + s * (0.2 + 0.8 * Math.min(liftVal, 1));

    return {
      width: baseW * w ** flex.width,
      height: baseH / w,
      baseW,
      baseH,
      lift: liftVal,
      bend: clamp(this.pos.velocity / 1800, -0.35, 0.35),
      atRest: !moving && !opts.raised,
    };
  }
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

export const MATERIAL_LENS: GlassMaterialPreset = {
  ...MATERIAL_REGULAR,
  refraction: 20,
  depth: 9.4,
  outerRefraction: 6,
  outerDepth: 1.6,
  dispersion: 0.17,
  blur: 0,
  lightRange: [0.15, 1],
  darkRange: [0.06, 1],
  saturation: 1.06,
  rim: 1,
  rimWidth: 0.75,
  rimBase: 0.06,
  darkEdge: 0.92,
  lightSpill: 0,
  innerGlow: 0.2,
  innerShadow: 0.09,
  shadow: 0.17,
  shadowRadius: 9,
  shadowY: 5,
  shadowTint: 0.95,
  tint: null,
  tintFollow: 0,
};

export const MATERIAL_THICK: GlassMaterialPreset = {
  ...MATERIAL_REGULAR,
  refraction: 34,
  depth: 26,
  outerRefraction: 4,
  outerDepth: 5,
  dispersion: 0.1,
  blur: 11,
  lightRange: [0.68, 1],
  darkRange: [0.09, 0.44],
  saturation: 1.6,
  shadow: 0.26,
  shadowRadius: 34,
  shadowY: 14,
  lightSpill: 0.26,
  innerGlow: 0.1,
};

/** Port of rust-glass Painter::glass presence thickening. */
export function applyPresence(
  m: GlassMaterialPreset,
  presence: number
): GlassMaterialPreset {
  const p = clamp(presence, 0, 1);
  return {
    ...m,
    refraction: m.refraction * p,
    outerRefraction: m.outerRefraction * p,
    pinch: m.pinch * p,
    blur: m.blur * Math.sqrt(p),
    magnify: lerp(1, m.magnify, p),
    lightSpill: m.lightSpill * p,
    shadow: m.shadow * p,
  };
}

export function scaleMaterial(
  m: GlassMaterialPreset,
  k: number
): GlassMaterialPreset {
  return {
    ...m,
    refraction: m.refraction * k,
    depth: m.depth * k,
    outerRefraction: m.outerRefraction * k,
    outerDepth: m.outerDepth * k,
    pinch: m.pinch * k,
    pinchWidth: m.pinchWidth * k,
    rimWidth: m.rimWidth * Math.sqrt(Math.max(k, 1)),
    shadowRadius: m.shadowRadius * k,
    shadowY: m.shadowY * k,
  };
}

/** Port of rust-glass thumb_glass: blends resting opaque knob into clear lens. */
export function buildThumbMaterial(
  lift: number,
  knob: RgbaTuple,
  k: number,
  lensBlur = 0
): GlassMaterialPreset {
  const lens = scaleMaterial(
    lensBlur > 0 ? { ...MATERIAL_LENS, blur: lensBlur } : MATERIAL_LENS,
    k
  );
  const restBlur = 9;
  const restRimW = 0.6 * Math.sqrt(Math.max(k, 1));
  const t = clamp(lift, 0, 1);
  // Knob turns clear early in the lift while the lens keeps growing.
  const tintAlpha = knob[3] * Math.max(0, 1 - t * 1.35) ** 1.2;
  return {
    refraction: lerp(0, lens.refraction, t),
    depth: lens.depth,
    outerRefraction: lerp(0, lens.outerRefraction, t),
    outerDepth: lens.outerDepth,
    pinch: lerp(0, lens.pinch, t),
    pinchWidth: lens.pinchWidth,
    sideways: lens.sideways,
    dispersion: lerp(0, lens.dispersion, t),
    cornerDispersion: lens.cornerDispersion,
    blur: lerp(restBlur, lens.blur, Math.min(t * 1.1, 1)),
    magnify: lens.magnify,
    lightRange: lens.lightRange,
    darkRange: lens.darkRange,
    saturation: lens.saturation,
    rim: lerp(1, lens.rim, t),
    rimWidth: lerp(restRimW, lens.rimWidth, t),
    rimBase: lerp(0.3, lens.rimBase, t),
    darkEdge: lerp(0, lens.darkEdge, t),
    lightSpill: lerp(0, lens.lightSpill, t),
    innerGlow: lerp(0, lens.innerGlow, t),
    innerShadow: lerp(0, lens.innerShadow, t),
    shadow: lerp(0.15, lens.shadow, t),
    shadowRadius: lerp(9 * k, lens.shadowRadius, t),
    shadowY: lerp(2.5 * k, lens.shadowY, t),
    shadowTint: lerp(0, lens.shadowTint, t),
    tint: [knob[0], knob[1], knob[2], tintAlpha],
    tintFollow: 0,
  };
}

export function lerpMaterial(
  a: GlassMaterialPreset,
  b: GlassMaterialPreset,
  t: number
): GlassMaterialPreset {
  const k = clamp(t, 0, 1);
  return {
    refraction: lerp(a.refraction, b.refraction, k),
    depth: lerp(a.depth, b.depth, k),
    outerRefraction: lerp(a.outerRefraction, b.outerRefraction, k),
    outerDepth: lerp(a.outerDepth, b.outerDepth, k),
    pinch: lerp(a.pinch, b.pinch, k),
    pinchWidth: lerp(a.pinchWidth, b.pinchWidth, k),
    sideways: lerp(a.sideways, b.sideways, k),
    dispersion: lerp(a.dispersion, b.dispersion, k),
    cornerDispersion: lerp(a.cornerDispersion, b.cornerDispersion, k),
    blur: lerp(a.blur, b.blur, k),
    magnify: lerp(a.magnify, b.magnify, k),
    lightRange: [
      lerp(a.lightRange[0], b.lightRange[0], k),
      lerp(a.lightRange[1], b.lightRange[1], k),
    ],
    darkRange: [
      lerp(a.darkRange[0], b.darkRange[0], k),
      lerp(a.darkRange[1], b.darkRange[1], k),
    ],
    saturation: lerp(a.saturation, b.saturation, k),
    rim: lerp(a.rim, b.rim, k),
    rimWidth: lerp(a.rimWidth, b.rimWidth, k),
    rimBase: lerp(a.rimBase, b.rimBase, k),
    darkEdge: lerp(a.darkEdge, b.darkEdge, k),
    lightSpill: lerp(a.lightSpill, b.lightSpill, k),
    innerGlow: lerp(a.innerGlow, b.innerGlow, k),
    innerShadow: lerp(a.innerShadow, b.innerShadow, k),
    shadow: lerp(a.shadow, b.shadow, k),
    shadowRadius: lerp(a.shadowRadius, b.shadowRadius, k),
    shadowY: lerp(a.shadowY, b.shadowY, k),
    shadowTint: lerp(a.shadowTint, b.shadowTint, k),
    tint: k < 0.5 ? a.tint : b.tint,
    tintFollow: lerp(a.tintFollow, b.tintFollow, k),
  };
}

export interface MenuMorphRect {
  cx: number;
  cy: number;
  width: number;
  height: number;
  radius: number;
  alongY: boolean;
  dir: number;
}

export const MENU_MORPH = {
  openPace: { response: 0.34, damping: 0.92 },
  closePace: { response: 0.26, damping: 1 },
  // Tasteful button-to-menu throw inspired by liquid-glass MENU, tuned to rust-glass tempo.
  reach: { response: 0.34, damping: 0.74 },
  size: { response: 0.3, damping: 0.94 },
  reachAcross: { response: 0.38, damping: 0.8 },
  sizeAcross: { response: 0.4, damping: 0.82 },
  closeShape: { response: 0.28, damping: 0.96 },
  round: 0.5,
  roundFrom: 0.45,
  roundUntil: 0.82,
  contentZoom: 0.06,
  contentZoomFrom: 0.35,
  formingBlur: 10,
} as const;

function morphAxis(
  c0: number,
  h0: number,
  c1: number,
  h1: number,
  edge: number,
  size: number
) {
  const dh = h1 - h0;
  const w = clamp(Math.abs(c1 - c0) / Math.max(Math.abs(dh), 1), 0, 1);
  const q = lerp(edge, size, w);
  return {
    half: Math.max(h0 + dh * q, 0.5),
    mid: c0 + (c1 - c0) * edge + w * Math.sign(c1 - c0) * dh * (edge - q),
  };
}

export function computeMenuMorphRect(
  anchor: { left: number; top: number; width: number; height: number },
  target: { left: number; top: number; width: number; height: number },
  springs: {
    pace: number;
    edgeA: number;
    sizeA: number;
    edgeX: number;
    sizeX: number;
  },
  panelRadius = 22
): MenuMorphRect {
  const acx = anchor.left + anchor.width * 0.5;
  const acy = anchor.top + anchor.height * 0.5;
  const ahx = anchor.width * 0.5;
  const ahy = anchor.height * 0.5;

  const tcx = target.left + target.width * 0.5;
  const tcy = target.top + target.height * 0.5;
  const thx = target.width * 0.5;
  const thy = target.height * 0.5;

  const apartY =
    target.top >= anchor.top + anchor.height - 0.5 ||
    target.top + target.height <= anchor.top + 0.5;
  const apartX =
    target.left >= anchor.left + anchor.width - 0.5 ||
    target.left + target.width <= anchor.left + 0.5;
  const offX = Math.abs(tcx - acx) / Math.max(target.width, 1);
  const offY = Math.abs(tcy - acy) / Math.max(target.height, 1);
  const alongY = apartY === apartX ? offY >= offX : apartY;

  const x = morphAxis(
    acx,
    ahx,
    tcx,
    thx,
    alongY ? springs.edgeX : springs.edgeA,
    alongY ? springs.sizeX : springs.sizeA
  );
  const y = morphAxis(
    acy,
    ahy,
    tcy,
    thy,
    alongY ? springs.edgeA : springs.edgeX,
    alongY ? springs.sizeA : springs.sizeX
  );

  const half = Math.min(x.half, y.half);
  const far = clamp(springs.pace, 0, 1);
  const own = lerp(Math.min(ahx, ahy), Math.min(panelRadius, half), far);
  const pill = Math.min(half, Math.max(own, 2 * MENU_MORPH.round * half));
  const radius = Math.min(
    half,
    lerp(
      own,
      pill,
      1 - smoothstep(MENU_MORPH.roundFrom, MENU_MORPH.roundUntil, far)
    )
  );
  const dir = Math.sign(alongY ? tcy - acy : tcx - acx) || 1;

  return {
    cx: x.mid,
    cy: y.mid,
    width: x.half * 2,
    height: y.half * 2,
    radius,
    alongY,
    dir,
  };
}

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
