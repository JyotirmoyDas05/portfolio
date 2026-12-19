export type ClusterShape = {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  r: number;
  /** Superellipse corner exponent (`2` = circle, `~2.15` = continuous capsule). */
  power?: number;
  k?: number;
};

export type ClusterPair = {
  a: number;
  b: number;
  k: number;
};

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / span, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Resolves capsule corner exponent smoothly from aspect ratio (`rust-glass` parity). */
export function capsulePower(hw: number, hh: number): number {
  const short = Math.max(1, Math.min(hw, hh));
  const long = Math.max(hw, hh);
  const k = clamp((long / short - 1) / 0.3, 0, 1);
  return 2 + 0.16 * k;
}

/** Signed distance to an axis-aligned rounded rectangle centered at `(cx, cy)`. */
export function sdRoundRect(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  r: number,
  power = 2
): number {
  const cr = Math.min(Math.max(r, 0.001), hw, hh);
  const qx = Math.abs(px - cx) - hw + cr;
  const qy = Math.abs(py - cy) - hh + cr;
  if (qx > 0 && qy > 0) {
    if (power <= 2.005) {
      return Math.hypot(qx, qy) - cr;
    }
    const ux = qx / cr;
    const uy = qy / cr;
    const l = (ux ** power + uy ** power) ** (1 / power);
    const k = Math.max(l, 1e-6) ** (1 - power);
    const gx = (ux ** (power - 1) * k) / cr;
    const gy = (uy ** (power - 1) * k) / cr;
    return (l - 1) / (Math.hypot(gx, gy) || 1e-5);
  }
  return Math.max(qx, qy) - cr;
}

/**
 * Signed distance and analytic outward normal `[d, nx, ny]` of a squircle-cornered
 * box (`rust-glass` `sd_squircle` port).
 */
export function sdSquircleGrad(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  r: number,
  power: number,
  out: Float64Array,
  offset = 0
): void {
  const cr = Math.min(Math.max(r, 0.001), hw, hh);
  const dx = px - cx;
  const dy = py - cy;
  const sx = dx >= 0 ? 1 : -1;
  const sy = dy >= 0 ? 1 : -1;
  const qx = Math.abs(dx) - (hw - cr);
  const qy = Math.abs(dy) - (hh - cr);
  if (qx > 0 && qy > 0) {
    if (power <= 2.005) {
      const len = Math.hypot(qx, qy) || 1e-5;
      out[offset] = len - cr;
      out[offset + 1] = (sx * qx) / len;
      out[offset + 2] = (sy * qy) / len;
      return;
    }
    const ux = qx / cr;
    const uy = qy / cr;
    const l = (ux ** power + uy ** power) ** (1 / power);
    const k = Math.max(l, 1e-6) ** (1 - power);
    const gx = (ux ** (power - 1) * k) / cr;
    const gy = (uy ** (power - 1) * k) / cr;
    const gl = Math.hypot(gx, gy) || 1e-5;
    out[offset] = (l - 1) / gl;
    out[offset + 1] = (sx * gx) / gl;
    out[offset + 2] = (sy * gy) / gl;
    return;
  }
  const ex = qx - cr;
  const ey = qy - cr;
  if (ex > ey) {
    out[offset] = ex;
    out[offset + 1] = sx;
    out[offset + 2] = 0;
  } else {
    out[offset] = ey;
    out[offset + 1] = 0;
    out[offset + 2] = sy;
  }
}

/**
 * Polynomial smooth-minimum (C1).
 * `mix(b, a, h) = b*(1-h) + a*h` ensures h=1 yields `a`, h=0 yields `b`.
 */
export function smin(a: number, b: number, k: number): number {
  if (k <= 1e-4) return a < b ? a : b;
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b * (1 - h) + a * h - k * h * (1 - h);
}

/** Euclidean rounded-box gap between two shapes (negative when overlapping). */
export function clusterGap(
  a: Pick<ClusterShape, "cx" | "cy" | "hw" | "hh">,
  b: Pick<ClusterShape, "cx" | "cy" | "hw" | "hh">
): number {
  const gx = Math.abs(a.cx - b.cx) - (a.hw + b.hw);
  const gy = Math.abs(a.cy - b.cy) - (a.hh + b.hh);
  return (
    Math.hypot(Math.max(gx, 0), Math.max(gy, 0)) + Math.min(Math.max(gx, gy), 0)
  );
}

/** Proximity reach in px at which neighbouring elements begin melting. */
export function cohesionSoftness(
  minHeight: number,
  overrideSoftness?: number
): number {
  if (overrideSoftness !== undefined) return Math.max(0, overrideSoftness);
  return clamp(minHeight * 0.18, 6, 9);
}

/** Reference join ramp (`0` at `>= soft`, `1` at `<= soft * 0.1`). */
export function cohesionJoin(gap: number, soft: number): number {
  if (soft <= 0) return 0;
  return 1 - smoothstep(soft * 0.1, soft, gap);
}

/** Smooth-min meniscus curvature radius `k` (`rust-glass` `fuse` scale). */
export function cohesionBridgeK(
  join: number,
  minHeight: number,
  explicitFuse?: number
): number {
  if (explicitFuse !== undefined) return Math.max(0, explicitFuse);
  return clamp(minHeight * 0.38, 12, 22) * join;
}

/** Target smooth-min `k` as a function of edge gap, reach, and height. */
export function cohesionK(
  gap: number,
  soft: number,
  minHeight = 48,
  explicitFuse?: number
): number {
  return cohesionBridgeK(cohesionJoin(gap, soft), minHeight, explicitFuse);
}

/**
 * Evaluates merged SDF across `shapes` and `pairs` using sequential smooth-min
 * folding matching `rust-glass`'s `field()`.
 */
export function evalClusterField(
  x: number,
  y: number,
  shapes: readonly ClusterShape[],
  pairs: readonly ClusterPair[],
  distScratch?: Float64Array,
  pairLookup?: Float64Array
): number {
  const n = shapes.length;
  if (n === 0) return 1e6;
  const ds = distScratch ?? new Float64Array(n);
  const s0 = shapes[0];
  let fd = sdRoundRect(
    x,
    y,
    s0.cx,
    s0.cy,
    s0.hw,
    s0.hh,
    s0.r,
    s0.power ?? capsulePower(s0.hw, s0.hh)
  );
  ds[0] = fd;
  let nearestIdx = 0;
  let nearestD = fd;

  for (let i = 1; i < n; i++) {
    const s = shapes[i];
    const bd = sdRoundRect(
      x,
      y,
      s.cx,
      s.cy,
      s.hw,
      s.hh,
      s.r,
      s.power ?? capsulePower(s.hw, s.hh)
    );
    ds[i] = bd;

    let k = 0;
    if (pairLookup) {
      k = pairLookup[nearestIdx * n + i];
      if (k <= 0.01) {
        for (let m = 0; m < i; m++) {
          const pm = pairLookup[m * n + i];
          if (pm > k && ds[m] < fd + pm) k = pm;
        }
      }
    } else {
      for (let p = 0; p < pairs.length; p++) {
        const pair = pairs[p];
        if (
          pair.k > k &&
          ((pair.b === i && pair.a < i) || (pair.a === i && pair.b < i))
        ) {
          const other = pair.b === i ? pair.a : pair.b;
          if (other === nearestIdx || ds[other] < fd + pair.k) k = pair.k;
        }
      }
    }

    if (k > 0.01) {
      const t = clamp(0.5 + (0.5 * (bd - fd)) / k, 0, 1);
      fd = bd * (1 - t) + fd * t - k * t * (1 - t);
    } else if (bd < fd) {
      fd = bd;
    }

    if (bd < nearestD) {
      nearestD = bd;
      nearestIdx = i;
    }
  }
  return fd;
}

export type FieldGradScratch = {
  dists: Float64Array;
  grads: Float64Array;
  premulTint: Float64Array;
  out: Float64Array; // [d, nx, ny, half, r, g, b, a]
};

export function createFieldGradScratch(n: number): FieldGradScratch {
  return {
    dists: new Float64Array(n),
    grads: new Float64Array(n * 3),
    premulTint: new Float64Array(n * 4),
    out: new Float64Array(8),
  };
}

/**
 * Single-pass analytic squircle field + smooth normal + premultiplied tint mixer
 * (`rust-glass` `glass.wgsl:118-138` parity). Result written to `scratch.out`.
 */
export function evalClusterFieldGrad(
  x: number,
  y: number,
  shapes: readonly ClusterShape[],
  pairLookup: Float64Array,
  scratch: FieldGradScratch
): void {
  const n = shapes.length;
  const out = scratch.out;
  if (n === 0) {
    out[0] = 1e6;
    return;
  }

  const ds = scratch.dists;
  const gs = scratch.grads;
  const ts = scratch.premulTint;

  const s0 = shapes[0];
  sdSquircleGrad(
    x,
    y,
    s0.cx,
    s0.cy,
    s0.hw,
    s0.hh,
    s0.r,
    s0.power ?? capsulePower(s0.hw, s0.hh),
    gs,
    0
  );
  let fd = gs[0];
  let fnx = gs[1];
  let fny = gs[2];
  let fhalf = Math.min(s0.hw, s0.hh);
  let tr = ts[0];
  let tg = ts[1];
  let tb = ts[2];
  let ta = ts[3];

  ds[0] = fd;
  let nearestIdx = 0;
  let nearestD = fd;

  for (let i = 1; i < n; i++) {
    const s = shapes[i];
    const gOff = i * 3;
    sdSquircleGrad(
      x,
      y,
      s.cx,
      s.cy,
      s.hw,
      s.hh,
      s.r,
      s.power ?? capsulePower(s.hw, s.hh),
      gs,
      gOff
    );
    const bd = gs[gOff];
    const bnx = gs[gOff + 1];
    const bny = gs[gOff + 2];
    const bhalf = Math.min(s.hw, s.hh);
    ds[i] = bd;

    let k = pairLookup[nearestIdx * n + i];
    if (k <= 0.01) {
      for (let m = 0; m < i; m++) {
        const pm = pairLookup[m * n + i];
        if (pm > k && ds[m] < fd + pm) k = pm;
      }
    }

    const tOff = i * 4;
    if (k > 0.01) {
      const t = clamp(0.5 + (0.5 * (bd - fd)) / k, 0, 1);
      const omt = 1 - t;
      fd = bd * omt + fd * t - k * t * omt;
      fnx = bnx * omt + fnx * t;
      fny = bny * omt + fny * t;
      fhalf = bhalf * omt + fhalf * t;
      tr = ts[tOff] * omt + tr * t;
      tg = ts[tOff + 1] * omt + tg * t;
      tb = ts[tOff + 2] * omt + tb * t;
      ta = ts[tOff + 3] * omt + ta * t;
    } else if (bd < fd) {
      fd = bd;
      fnx = bnx;
      fny = bny;
      fhalf = bhalf;
      tr = ts[tOff];
      tg = ts[tOff + 1];
      tb = ts[tOff + 2];
      ta = ts[tOff + 3];
    }

    if (bd < nearestD) {
      nearestD = bd;
      nearestIdx = i;
    }
  }

  const nlen = Math.hypot(fnx, fny) || 1;
  out[0] = fd;
  out[1] = fnx / nlen;
  out[2] = fny / nlen;
  out[3] = fhalf;
  out[4] = tr;
  out[5] = tg;
  out[6] = tb;
  out[7] = ta;
}

// Marching Squares lookup table (edge pairs [fromEdge, toEdge] in CCW order around <0 regions).
// Edges: 0=Top(TL->TR), 1=Right(TR->BR), 2=Bottom(BR->BL), 3=Left(BL->TL).
const MS_EDGES: readonly (readonly [number, number])[][] = [
  [], // 0
  [[3, 0]], // 1: TL
  [[0, 1]], // 2: TR
  [[3, 1]], // 3: TL+TR
  [[1, 2]], // 4: BR
  [
    [3, 0],
    [1, 2],
  ], // 5: TL+BR (saddle)
  [[0, 2]], // 6: TR+BR
  [[3, 2]], // 7: TL+TR+BR
  [[2, 3]], // 8: BL
  [[2, 0]], // 9: TL+BL
  [
    [0, 1],
    [2, 3],
  ], // 10: TR+BL (saddle)
  [[2, 1]], // 11: TL+TR+BL
  [[1, 3]], // 12: BR+BL
  [[1, 0]], // 13: TL+BR+BL
  [[0, 3]], // 14: TR+BR+BL
  [], // 15
];

const MS_SADDLE_ALT_5: readonly [number, number][] = [
  [3, 2],
  [1, 0],
];
const MS_SADDLE_ALT_10: readonly [number, number][] = [
  [0, 3],
  [2, 1],
];

function refineZero(
  x0: number,
  y0: number,
  d0: number,
  x1: number,
  y1: number,
  d1: number,
  evalFn: (x: number, y: number) => number
): [number, number] {
  let loX = d0 < 0 ? x0 : x1;
  let loY = d0 < 0 ? y0 : y1;
  let hiX = d0 < 0 ? x1 : x0;
  let hiY = d0 < 0 ? y1 : y0;
  const t = d0 / (d0 - d1 || 1e-9);
  let mx = x0 + (x1 - x0) * t;
  let my = y0 + (y1 - y0) * t;
  // Two bisection refinements lock curved corners & necks onto d=0 within ~0.1px
  for (let i = 0; i < 2; i++) {
    const dm = evalFn(mx, my);
    if (dm < 0) {
      loX = mx;
      loY = my;
    } else {
      hiX = mx;
      hiY = my;
    }
    mx = (loX + hiX) * 0.5;
    my = (loY + hiY) * 0.5;
  }
  return [mx, my];
}

export type ContourResult = {
  path: string;
  loopCount: number;
};

/**
 * Extracts clean closed SVG contours for arbitrary 2D SDF unions via Marching Squares
 * with asymptotic saddle decider and edge root refinement.
 */
export function extractClusterContour(
  shapes: readonly ClusterShape[],
  pairs: readonly ClusterPair[],
  width: number,
  height: number,
  step = 2.5
): ContourResult {
  if (shapes.length === 0) return { path: "", loopCount: 0 };

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxK = 0;
  for (let i = 0; i < shapes.length; i++) {
    const s = shapes[i];
    if (s.cx - s.hw < minX) minX = s.cx - s.hw;
    if (s.cy - s.hh < minY) minY = s.cy - s.hh;
    if (s.cx + s.hw > maxX) maxX = s.cx + s.hw;
    if (s.cy + s.hh > maxY) maxY = s.cy + s.hh;
  }
  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i].k > maxK) maxK = pairs[i].k;
  }

  const pad = maxK * 0.5 + step * 2;
  const x0Box = Math.max(0, Math.floor(minX - pad));
  const y0Box = Math.max(0, Math.floor(minY - pad));
  const x1Box = Math.min(width, Math.ceil(maxX + pad));
  const y1Box = Math.min(height, Math.ceil(maxY + pad));

  const spanW = Math.max(step, x1Box - x0Box);
  const spanH = Math.max(step, y1Box - y0Box);
  const cols = Math.ceil(spanW / step) + 1;
  const rows = Math.ceil(spanH / step) + 1;

  const n = shapes.length;
  const pairLookup = new Float64Array(n * n);
  for (let i = 0; i < pairs.length; i++) {
    const { a, b, k } = pairs[i];
    if (k > pairLookup[a * n + b]) {
      pairLookup[a * n + b] = k;
      pairLookup[b * n + a] = k;
    }
  }
  const distScratch = new Float64Array(n);
  const evalFn = (px: number, py: number) =>
    evalClusterField(px, py, shapes, pairs, distScratch, pairLookup);

  const grid = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const gy = y0Box + r * step;
    const rowOff = r * cols;
    for (let c = 0; c < cols; c++) {
      grid[rowOff + c] = evalFn(x0Box + c * step, gy);
    }
  }

  type Point = [number, number];
  const segments: { startKey: string; endKey: string; a: Point; b: Point }[] =
    [];
  const adj = new Map<string, number[]>();
  const keyOf = (p: Point) =>
    `${Math.round(p[0] * 32)},${Math.round(p[1] * 32)}`;

  // Edge crossing cache per grid edge so shared vertices match identically
  const hEdges = new Map<number, Point>();
  const vEdges = new Map<number, Point>();

  const getEdgePoint = (c: number, r: number, edge: number): Point => {
    if (edge === 0 || edge === 2) {
      const rr = edge === 0 ? r : r + 1;
      const idx = rr * cols + c;
      const cached = hEdges.get(idx);
      if (cached) return cached;
      const xA = x0Box + c * step;
      const xB = xA + step;
      const y = y0Box + rr * step;
      const pt = refineZero(xA, y, grid[idx], xB, y, grid[idx + 1], evalFn);
      hEdges.set(idx, pt);
      return pt;
    }
    const cc = edge === 3 ? c : c + 1;
    const idx = r * cols + cc;
    const cached = vEdges.get(idx);
    if (cached) return cached;
    const x = x0Box + cc * step;
    const yA = y0Box + r * step;
    const yB = yA + step;
    const pt = refineZero(x, yA, grid[idx], x, yB, grid[idx + cols], evalFn);
    vEdges.set(idx, pt);
    return pt;
  };

  for (let r = 0; r < rows - 1; r++) {
    const rowOff = r * cols;
    const nextOff = (r + 1) * cols;
    for (let c = 0; c < cols - 1; c++) {
      const d0 = grid[rowOff + c];
      const d1 = grid[rowOff + c + 1];
      const d2 = grid[nextOff + c + 1];
      const d3 = grid[nextOff + c];
      const mask =
        (d0 < 0 ? 1 : 0) |
        (d1 < 0 ? 2 : 0) |
        (d2 < 0 ? 4 : 0) |
        (d3 < 0 ? 8 : 0);
      if (mask === 0 || mask === 15) continue;

      let pairsList: readonly (readonly [number, number])[] = MS_EDGES[mask];
      if (mask === 5 || mask === 10) {
        const dc = evalFn(x0Box + (c + 0.5) * step, y0Box + (r + 0.5) * step);
        if (dc < 0) {
          pairsList = mask === 5 ? MS_SADDLE_ALT_5 : MS_SADDLE_ALT_10;
        }
      }

      for (let i = 0; i < pairsList.length; i++) {
        const [eFrom, eTo] = pairsList[i];
        const pFrom = getEdgePoint(c, r, eFrom);
        const pTo = getEdgePoint(c, r, eTo);
        const startKey = keyOf(pFrom);
        const endKey = keyOf(pTo);
        if (startKey === endKey) continue;
        const segIdx = segments.length;
        segments.push({ startKey, endKey, a: pFrom, b: pTo });
        const list = adj.get(startKey);
        if (list) list.push(segIdx);
        else adj.set(startKey, [segIdx]);
      }
    }
  }

  const visited = new Uint8Array(segments.length);
  let path = "";
  let loopCount = 0;

  for (let i = 0; i < segments.length; i++) {
    if (visited[i]) continue;
    visited[i] = 1;
    const loop: Point[] = [segments[i].a, segments[i].b];
    let curKey = segments[i].endKey;
    const firstKey = segments[i].startKey;
    let safety = segments.length + 1;

    while (curKey !== firstKey && safety-- > 0) {
      const nextList = adj.get(curKey);
      if (!nextList) break;
      let picked = -1;
      for (let j = 0; j < nextList.length; j++) {
        const idx = nextList[j];
        if (!visited[idx]) {
          picked = idx;
          break;
        }
      }
      if (picked === -1) break;
      visited[picked] = 1;
      loop.push(segments[picked].b);
      curKey = segments[picked].endKey;
    }

    if (loop.length >= 3) {
      loopCount++;
      const n = loop.length;
      const last = loop[n - 1];
      const first = loop[0];
      path += `M${((last[0] + first[0]) * 0.5).toFixed(1)} ${((last[1] + first[1]) * 0.5).toFixed(1)}`;
      for (let k = 0; k < n; k++) {
        const cur = loop[k];
        const nxt = loop[(k + 1) % n];
        path += `Q${cur[0].toFixed(1)} ${cur[1].toFixed(1)} ${((cur[0] + nxt[0]) * 0.5).toFixed(1)} ${((cur[1] + nxt[1]) * 0.5).toFixed(1)}`;
      }
      path += "Z";
    }
  }

  return { path, loopCount };
}
