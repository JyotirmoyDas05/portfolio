import {
  capsulePower,
  clamp,
  type ClusterPair,
  type ClusterShape,
  createFieldGradScratch,
  evalClusterFieldGrad,
  smoothstep,
} from "@/registry/liquid-glass-lib/cluster-sdf";

export type ClusterTintMember = {
  isClear: boolean;
  tint: number;
  rgba: [number, number, number, number] | null;
};

export type ClusterMapOptions = {
  shapes: readonly ClusterShape[];
  pairs: readonly ClusterPair[];
  width: number;
  height: number;
  scale?: number;
  bezelWidth?: number;
  glassThickness?: number;
  refractiveIndex?: number;
  specularAngle?: number;
  tintMembers?: readonly ClusterTintMember[];
  clearRgba?: readonly [number, number, number, number];
  isDark?: boolean;
};

/** Quarter-circle bevel profile (`rust-glass` `glass.wgsl:155`). */
function bevel(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - Math.sqrt(Math.max(0, 1 - u * u));
}

export function clusterBezelMaxDisp(bezelWidth = 18): number {
  return Math.min(26, Math.max(12, bezelWidth * 1.35));
}

const COLOR_DECODE_CACHE = new Map<
  string,
  [number, number, number, number] | null
>();
let colorDecodeCtx: CanvasRenderingContext2D | null = null;

/**
 * Decodes any browser-supported CSS color (`oklch()`, `oklab()`, `color(display-p3 ...)`,
 * `hsl()`, `rgb()`, hex, named) into `[r, g, b, a]` via a cached 1x1 Canvas readback.
 */
export function parseCssRgba(
  css: string | null
): [number, number, number, number] | null {
  if (!css) return null;
  const key = css.trim();
  if (!key || key === "transparent") return null;

  const cached = COLOR_DECODE_CACHE.get(key);
  if (cached !== undefined) return cached;

  const rgbMatch =
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(
      key
    );
  if (rgbMatch) {
    const r = clamp(Number(rgbMatch[1]), 0, 255);
    const g = clamp(Number(rgbMatch[2]), 0, 255);
    const b = clamp(Number(rgbMatch[3]), 0, 255);
    let a = 1;
    if (rgbMatch[4] !== undefined) {
      a = rgbMatch[4].endsWith("%")
        ? Number(rgbMatch[4].slice(0, -1)) / 100
        : Number(rgbMatch[4]);
    }
    const val: [number, number, number, number] | null =
      Number.isFinite(a) && a > 0.001 ? [r, g, b, clamp(a, 0, 1)] : null;
    if (COLOR_DECODE_CACHE.size < 128) COLOR_DECODE_CACHE.set(key, val);
    return val;
  }

  if (typeof document === "undefined") return null;
  if (!colorDecodeCtx) {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    colorDecodeCtx = c.getContext("2d", { willReadFrequently: true });
  }
  const ctx = colorDecodeCtx;
  if (!ctx) return null;

  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "rgba(0,0,0,0)";
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, 1, 1);
  const px = ctx.getImageData(0, 0, 1, 1).data;
  const alpha = px[3] / 255;
  const val: [number, number, number, number] | null =
    alpha > 0.004 ? [px[0], px[1], px[2], alpha] : null;
  if (COLOR_DECODE_CACHE.size < 128) COLOR_DECODE_CACHE.set(key, val);
  return val;
}

/** Rasterizes the SVG contour polyline onto an alpha mask canvas for in-filter `feComposite`. */
export function renderContourMaskCanvas(
  contourPath: string,
  width: number,
  height: number,
  scale = 1,
  reuseCanvas: HTMLCanvasElement | null = null
): HTMLCanvasElement | null {
  const bw = Math.max(1, Math.ceil(width * scale));
  const bh = Math.max(1, Math.ceil(height * scale));
  const canvas = reuseCanvas ?? document.createElement("canvas");
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, bw, bh);
  if (!contourPath) return canvas;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fill(new Path2D(contourPath), "evenodd");
  return canvas;
}

/**
 * Generates matching RG bevel displacement, directional `rust-glass` Fresnel specular rim,
 * and smooth-min premultiplied tint maps in a single analytic SDF pass over the merged contour.
 */
export function buildClusterMaps({
  shapes,
  pairs,
  width,
  height,
  scale = 1,
  bezelWidth = 18,
  tintMembers,
  clearRgba = [255, 255, 255, 0.35],
  isDark = false,
}: ClusterMapOptions): {
  displacementImageData: ImageData;
  specularImageData: ImageData;
  tintImageData: ImageData | null;
  maxDisplacement: number;
} {
  const bw = Math.max(1, Math.ceil(width * scale));
  const bh = Math.max(1, Math.ceil(height * scale));
  const displacementImageData = new ImageData(bw, bh);
  const specularImageData = new ImageData(bw, bh);

  const dispU32 = new Uint32Array(displacementImageData.data.buffer);
  const specU32 = new Uint32Array(specularImageData.data.buffer);
  dispU32.fill(0xff008080);
  specU32.fill(0x00000000);

  const innerAmount = clusterBezelMaxDisp(bezelWidth);
  const maxDisplacement = innerAmount;

  const hasTinted = Boolean(
    tintMembers?.some((m) => !m.isClear && m.rgba !== null && m.rgba[3] > 0.004)
  );
  const tintImageData = hasTinted ? new ImageData(bw, bh) : null;
  const tintU32 = tintImageData
    ? new Uint32Array(tintImageData.data.buffer)
    : null;
  if (tintU32) tintU32.fill(0x00000000);

  if (shapes.length === 0) {
    return {
      displacementImageData,
      specularImageData,
      tintImageData,
      maxDisplacement: 1,
    };
  }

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

  const pad = maxK * 0.5 + 4;
  const pxMinX = Math.max(0, Math.floor((minX - pad) * scale));
  const pxMinY = Math.max(0, Math.floor((minY - pad) * scale));
  const pxMaxX = Math.min(bw - 1, Math.ceil((maxX + pad) * scale));
  const pxMaxY = Math.min(bh - 1, Math.ceil((maxY + pad) * scale));

  const n = shapes.length;
  const resolvedShapes: ClusterShape[] = shapes.map((s) => ({
    ...s,
    power: s.power ?? capsulePower(s.hw, s.hh),
  }));

  const pairLookup = new Float64Array(n * n);
  for (let p = 0; p < pairs.length; p++) {
    const { a, b, k } = pairs[p];
    if (k > pairLookup[a * n + b]) {
      pairLookup[a * n + b] = k;
      pairLookup[b * n + a] = k;
    }
  }

  const scratch = createFieldGradScratch(n);
  if (tintMembers) {
    for (let i = 0; i < n; i++) {
      const m = tintMembers[i];
      let r = clearRgba[0];
      let g = clearRgba[1];
      let b = clearRgba[2];
      let a = clearRgba[3];
      if (m) {
        if (m.isClear) {
          a = m.tint;
        } else if (m.rgba) {
          r = m.rgba[0];
          g = m.rgba[1];
          b = m.rgba[2];
          // Tinted glass keeps faint crystal depth (~0.84 cap for solid classes)
          a = m.rgba[3] >= 0.98 ? 0.84 : m.rgba[3];
        }
      }
      const off = i * 4;
      scratch.premulTint[off] = r * a;
      scratch.premulTint[off + 1] = g * a;
      scratch.premulTint[off + 2] = b * a;
      scratch.premulTint[off + 3] = a;
    }
  }

  const invScale = 1 / scale;
  const innerCutoff = -(bezelWidth + 2);
  const rimCutoff = 10;
  const lx = -Math.SQRT1_2;
  const ly = -Math.SQRT1_2;
  const rw = 1.5;
  const fieldOut = scratch.out;

  for (let py = pxMinY; py <= pxMaxY; py++) {
    const y = (py + 0.5) * invScale;
    const rowOff = py * bw;
    for (let px = pxMinX; px <= pxMaxX; px++) {
      const x = (px + 0.5) * invScale;
      evalClusterFieldGrad(x, y, resolvedShapes, pairLookup, scratch);
      const d = fieldOut[0];
      if (d > 1.25) continue;

      const idx = rowOff + px;

      if (tintU32 && d <= 0.5) {
        const ta = fieldOut[7];
        if (ta > 0.002) {
          const edgeAA = d <= -0.5 ? 1 : clamp(0.5 - d, 0, 1);
          const fr = clamp(fieldOut[4] / ta + 0.5, 0, 255) | 0;
          const fg = clamp(fieldOut[5] / ta + 0.5, 0, 255) | 0;
          const fb = clamp(fieldOut[6] / ta + 0.5, 0, 255) | 0;
          const fa = (clamp(ta, 0, 1) * edgeAA * 255 + 0.5) | 0;
          tintU32[idx] = (fa << 24) | (fb << 16) | (fg << 8) | fr;
        }
      }

      if (d < innerCutoff) continue;

      const nx = fieldOut[1];
      const ny = fieldOut[2];
      const depth = Math.max(-d, 0);
      const aa = d <= 0 ? 1 : clamp(1 - d / 1.25, 0, 1);

      // 1. Quarter-circle bevel refraction (smooth interior, tight optical rim)
      const shiftMag = bevel(depth / bezelWidth);
      const mag = shiftMag * aa;
      const r = (128 - nx * mag * 127 + 0.5) | 0;
      const g = (128 - ny * mag * 127 + 0.5) | 0;
      dispU32[idx] = (255 << 24) | (g << 8) | r;

      // 2. Directional top-left key + exit caustic halo across rim & molten necks
      if (depth > 0 && depth < rimCutoff) {
        const facing = nx * lx + ny * ly;
        const near = Math.max(facing, 0);
        const far = Math.max(-facing, 0);
        const line = Math.exp(-(((depth - rw * 0.55) / (rw * 0.68)) ** 2));
        const soft = Math.exp(-depth / (rw * 3.2));
        const profile = 0.62 * line + 0.38 * soft * (isDark ? 0.55 : 0.9);
        const halo =
          depth < 6
            ? Math.exp(-depth / 2.2) * 0.45 * smoothstep(0, 0.5, far)
            : 0;
        const dir = 0.55 * near ** 1.5 + 0.95 * far ** 1.2;
        const key = clamp(0.28 + 0.72 * dir, 0, 1);
        const rimIntensity = clamp((key * profile + far * halo) * aa, 0, 1);
        if (rimIntensity > 0.004) {
          const col = (255 * Math.min(1, 0.85 + 0.15 * rimIntensity) + 0.5) | 0;
          const alpha = (255 * rimIntensity + 0.5) | 0;
          specU32[idx] = (alpha << 24) | (col << 16) | (col << 8) | col;
        }
      }
    }
  }

  return {
    displacementImageData,
    specularImageData,
    tintImageData,
    maxDisplacement,
  };
}
