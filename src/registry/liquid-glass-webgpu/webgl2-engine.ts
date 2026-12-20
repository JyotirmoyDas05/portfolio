// 1:1 WebGL2 (GLSL ES 3.00) port of rust-glass shaders + onemorethink.dev smooth cursor rim.
// Uses a single shared offscreen WebGL2 context to avoid browser context limits.

import {
  type AdaptState,
  clamp,
  createAdapt,
  DEFAULT_LIGHT_DIR,
  type GlassMaterialPreset,
  lerp,
  MATERIAL_CLEAR,
  MATERIAL_REGULAR,
  PressController,
  resolveCorner,
  type RgbaTuple,
  stepAdapt,
  tintedMaterial,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

const MIPS = 6;
const MAX_SHAPES_PER_CLUSTER = 16;

const FULLSCREEN_VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 c = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(c * 2.0 - 1.0, 0.0, 1.0);
  vUv = c;
}
`;

const BLUR_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform int uLod;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 dim = vec2(textureSize(uSrc, uLod));
  vec2 px = 1.0 / max(dim, vec2(1.0));
  float fLod = float(uLod);
  vec4 c = textureLod(uSrc, vUv, fLod) * 4.0;
  c += textureLod(uSrc, vUv + px * vec2(-1.0, -1.0), fLod);
  c += textureLod(uSrc, vUv + px * vec2(1.0, -1.0), fLod);
  c += textureLod(uSrc, vUv + px * vec2(-1.0, 1.0), fLod);
  c += textureLod(uSrc, vUv + px * vec2(1.0, 1.0), fLod);
  fragColor = c / 8.0;
}
`;

const GLASS_VERT = `#version 300 es
uniform vec2 uSize;
uniform vec4 uBounds;
out vec2 vP;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vec2 p = mix(uBounds.xy, uBounds.zw, corner);
  vP = p;
  vec2 q = p / uSize * 2.0 - 1.0;
  gl_Position = vec4(q.x, -q.y, 0.0, 1.0);
}
`;

const GLASS_FRAG = `#version 300 es
precision highp float;

uniform sampler2D uBackdrop;
uniform vec2 uSize;
uniform vec2 uLight;
uniform vec2 uCursorDir;
uniform float uCursorMix;
uniform float uPpp;
uniform float uMaxLod;

uniform int uShapeCount;
uniform vec4 uShapePos[${MAX_SHAPES_PER_CLUSTER}];
uniform vec4 uShapeCorner[${MAX_SHAPES_PER_CLUSTER}];
uniform vec4 uShapeTint[${MAX_SHAPES_PER_CLUSTER}];

uniform vec4 uTintMeta;      // sideways, corner_disp, darkness, tint_follow
uniform vec4 uLens0;         // inner_amount, inner_height, outer_amount, outer_height
uniform vec4 uLens1;         // dispersion, blur, magnify, opacity
uniform vec4 uFace;          // face_lo, face_hi, saturation, light_bend
uniform vec4 uRim0;          // rim, rim_width, dark_edge, light_spill
uniform vec4 uRim1;          // inner_glow, inner_shadow, brightness, rim_base
uniform vec4 uPinch;         // pinch, pinch_width, origin.x, origin.y
uniform vec4 uShadow;        // shadow, shadow_radius, shadow_y, shadow_tint
uniform vec4 uGlow;          // glow_pos.x, glow_pos.y, glow, glow_radius
uniform float uFuse;

in vec2 vP;
out vec4 fragColor;

vec3 sd_squircle(vec2 p, vec2 halfSz, vec2 rIn, float n) {
  vec2 r = max(min(rIn, halfSz), vec2(0.001));
  vec2 s = mix(vec2(-1.0), vec2(1.0), step(vec2(0.0), p));
  vec2 q = abs(p) - (halfSz - r);
  if (q.x > 0.0 && q.y > 0.0) {
    vec2 u = q / r;
    float l = pow(pow(u.x, n) + pow(u.y, n), 1.0 / n);
    float k = pow(l, 1.0 - n);
    vec2 g = vec2(pow(u.x, n - 1.0), pow(u.y, n - 1.0)) * k / r;
    float gl = max(length(g), 1e-5);
    return vec3((l - 1.0) / gl, s * g / gl);
  }
  vec2 e = q - r;
  if (e.x > e.y) {
    return vec3(e.x, s.x, 0.0);
  }
  return vec3(e.y, 0.0, s.y);
}

float edge_aa(float d) {
  return smoothstep(0.72, -0.72, d);
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

struct Field {
  float d;
  vec2 n;
  vec4 tint;
  float halfMin;
};

Field evalField(vec2 p) {
  vec4 p0 = uShapePos[0];
  vec4 c0 = uShapeCorner[0];
  vec3 f0 = sd_squircle(p - p0.xy, p0.zw, c0.xy, c0.z);
  Field f;
  f.d = f0.x;
  f.n = f0.yz;
  f.tint = uShapeTint[0];
  f.halfMin = min(p0.z, p0.w);
  float kk = max(uFuse, 0.001);
  for (int i = 1; i < ${MAX_SHAPES_PER_CLUSTER}; i++) {
    if (i >= uShapeCount) break;
    vec4 pi = uShapePos[i];
    vec4 ci = uShapeCorner[i];
    vec3 b = sd_squircle(p - pi.xy, pi.zw, ci.xy, ci.z);
    float t = clamp(0.5 + 0.5 * (b.x - f.d) / kk, 0.0, 1.0);
    f.n = mix(b.yz, f.n, t);
    f.tint = mix(uShapeTint[i], f.tint, t);
    f.halfMin = mix(min(pi.z, pi.w), f.halfMin, t);
    f.d = mix(b.x, f.d, t) - kk * t * (1.0 - t);
  }
  f.n = f.n / max(length(f.n), 1e-4);
  return f;
}

float evalFieldD(vec2 p) {
  vec4 p0 = uShapePos[0];
  vec4 c0 = uShapeCorner[0];
  float d = sd_squircle(p - p0.xy, p0.zw, c0.xy, c0.z).x;
  float kk = max(uFuse, 0.001);
  for (int i = 1; i < ${MAX_SHAPES_PER_CLUSTER}; i++) {
    if (i >= uShapeCount) break;
    vec4 pi = uShapePos[i];
    vec4 ci = uShapeCorner[i];
    float b = sd_squircle(p - pi.xy, pi.zw, ci.xy, ci.z).x;
    float t = clamp(0.5 + 0.5 * (b - d) / kk, 0.0, 1.0);
    d = mix(b, d, t) - kk * t * (1.0 - t);
  }
  return d;
}

float bevel(float t) {
  float u = 1.0 - clamp(t, 0.0, 1.0);
  return 1.0 - sqrt(max(1.0 - u * u, 0.0));
}

float lens(float depth, float side, float w) {
  float wide = clamp(1.0 + 1.5 * w, 0.4, 3.0);
  float d = uLens0.z * bevel(depth / max(uLens0.w, 0.5))
    - uLens0.x * mix(1.0, side, uTintMeta.x) * bevel(depth / max(uLens0.y * wide, 0.5));
  if (uPinch.x > 0.0) {
    float h = sin(3.14159265 * clamp(depth / max(uPinch.y, 1.0), 0.0, 1.0));
    d += uPinch.x * (1.0 + 0.3 * w) * mix(1.0, 1.0 - side, uTintMeta.x) * h * h;
  }
  return d;
}

float gauss(float x) {
  return exp(-x * x);
}

vec3 bicubic(vec2 uv, float lod) {
  vec2 dim = vec2(textureSize(uBackdrop, int(lod)));
  vec2 x = uv * dim - 0.5;
  vec2 f = fract(x);
  vec2 i = floor(x);
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / dim;
  vec2 h1 = (i + 1.5 + w3 / g1) / dim;
  vec3 a = textureLod(uBackdrop, vec2(h0.x, h0.y), lod).rgb;
  vec3 b = textureLod(uBackdrop, vec2(h1.x, h0.y), lod).rgb;
  vec3 c = textureLod(uBackdrop, vec2(h0.x, h1.y), lod).rgb;
  vec3 d = textureLod(uBackdrop, vec2(h1.x, h1.y), lod).rgb;
  return mix(mix(d, c, g0.x), mix(b, a, g0.x), g0.y);
}

vec3 sample_bg(vec2 p, float r) {
  vec2 q = clamp(p, vec2(0.5), uSize - 0.5);
  vec2 uv = q / uSize;
  if (r < 0.35) {
    return textureLod(uBackdrop, uv, 0.0).rgb;
  }
  float lod = clamp(log2(1.0 + r * 0.75), 0.0, uMaxLod);
  float l0 = floor(lod);
  vec3 a = bicubic(uv, l0);
  if (lod - l0 < 0.02) {
    return a;
  }
  vec3 first = l0 < 0.5 ? textureLod(uBackdrop, uv, 0.0).rgb : a;
  return mix(first, bicubic(uv, min(l0 + 1.0, uMaxLod)), lod - l0);
}

vec3 sample_wide(vec2 p, float r) {
  vec2 q = clamp(p, vec2(0.5), uSize - 0.5);
  float lod = clamp(floor(log2(1.0 + r * 0.75) + 0.5), 0.0, uMaxLod);
  return bicubic(q / uSize, lod);
}

vec3 vibrance(vec3 c, float s) {
  return max(mix(vec3(luma(c)), c, s), vec3(0.0));
}

void main() {
  vec2 p = vP;
  Field f = evalField(p);
  float d = f.d;
  vec2 n = f.n;
  float cov = edge_aa(d);

  vec4 under = vec4(0.0);
  if (cov < 1.0 && uShadow.x > 0.001) {
    float ds = evalFieldD(p - vec2(0.0, uShadow.z));
    float soft = 1.0 / (1.0 + exp(ds / (uShadow.y * 0.38)));
    float contact = exp(-max(d, 0.0) / (1.2 * uPpp)) * min(uRim0.z, 0.3) * 0.30;
    float a = clamp(uShadow.x * soft + contact * uLens1.w, 0.0, 1.0);
    vec3 rgb = vec3(0.0);
    if (uShadow.w > 0.0 && a > 0.004) {
      vec2 q = p - n * (max(d, 0.0) + f.halfMin * 0.95);
      float spreadPx = max(f.halfMin * 1.6, 10.0 * uPpp);
      vec3 bg = vibrance(sample_wide(mix(q, uPinch.zw, 0.55), spreadPx), 2.4);
      rgb = min(bg * bg * 1.05, vec3(1.0)) * uShadow.w;
    }
    under = vec4(rgb * a, a);
  }

  vec4 outCol = under;
  if (cov > 0.0) {
    float depth = max(-d, 0.0);
    float op = uLens1.w;

    float cb = cos(uFace.w);
    float sb = sin(uFace.w);
    vec2 light = vec2(uLight.x * cb - uLight.y * sb, uLight.x * sb + uLight.y * cb);
    float facing = dot(n, light);
    float near = max(facing, 0.0);
    float far = max(-facing, 0.0);

    float even = mix(1.0, -0.55, smoothstep(0.0, 0.5, far));
    float dispersion = uLens1.x * even * (1.0 - uTintMeta.y);
    float corner = uLens1.x * 2.0 * n.x * n.y * uTintMeta.y;
    vec2 base = uPinch.zw + (p - uPinch.zw) / max(uLens1.z, 0.05);
    float side = n.x * n.x * n.x * n.x;
    float shift = lens(depth, side, 0.0);
    float foot = abs(1.0 - lens(depth + 0.5, side, 0.0) + lens(max(depth - 0.5, 0.0), side, 0.0));
    float blur = uLens1.y * mix(0.45, 1.0, smoothstep(0.0, max(uLens0.y, 1.0), depth));

    vec3 c;
    float spread = abs(shift * dispersion) + abs(corner) * 4.0 * step(depth, max(uPinch.y, uLens0.y));
    if (blur < 3.0 && (spread > 0.35 || foot > 1.3)) {
      vec3 sum = vec3(0.0);
      vec3 wsum = vec3(0.0);
      float rr = max(blur < 1.2 ? 0.0 : blur, min(foot * 0.09, 2.0));
      int steps = abs(corner) > 0.1 ? 16 : 8;
      for (int i = 0; i < 16; i++) {
        if (i >= steps) break;
        float t = (float(i) + 0.5) / float(steps);
        float sub = (float((i * 5 + 2) % steps) + 0.5) / float(steps) - 0.5;
        vec3 w = max(vec3(1.0) - abs(vec3(t) - vec3(0.0, 0.5, 1.0)) * 1.9, vec3(0.0));
        float hue = 1.0 - 2.0 * t;
        float k = lens(max(depth + sub, 0.0), side, corner * hue) * (1.0 + dispersion * hue) - sub;
        sum += sample_bg(base + n * k, rr) * w;
        wsum += w;
      }
      c = sum / max(wsum, vec3(1e-4));
    } else {
      blur = max(blur, min((foot - 1.0) * 0.4, 6.0));
      if (spread > 0.35) {
        c.r = sample_bg(base + n * shift * (1.0 + dispersion), blur).r;
        c.g = sample_bg(base + n * shift, blur).g;
        c.b = sample_bg(base + n * shift * (1.0 - dispersion), blur).b;
      } else {
        c = sample_bg(base + n * shift, blur);
      }
    }

    if (uRim0.w > 0.0) {
      float e = uRim0.w * (1.0 - 0.5 * uTintMeta.z) * exp(-depth / max(uLens0.y * 0.8, 1.0));
      if (e > 0.008) {
        vec2 q = p + n * (uLens0.y * 0.8 + 6.0 * uPpp);
        c = mix(c, vibrance(sample_wide(q, 14.0 * uPpp), 1.5), e);
      }
    }

    c = vibrance(c, mix(1.0, uFace.z, op));
    float lum = luma(c);
    float lo = mix(0.0, uFace.x, op);
    float hi = mix(1.0, uFace.y, op);
    c = vec3(lo) + c * (hi - lo);

    float ta = f.tint.a * op;
    if (ta > 0.0) {
      vec3 toned = f.tint.rgb * (0.86 + 0.26 * lum) + vec3(0.05 * lum);
      c = mix(c, mix(f.tint.rgb, toned, uTintMeta.w), ta);
    }

    float body = max(min(f.halfMin * 0.95, 34.0 * uPpp), 1.0);
    float e = 1.0 - smoothstep(0.0, body, depth);
    c = c * (1.0 - uRim1.y * e * e * near * op);
    c = mix(c, vec3(1.0), uRim1.x * e * e * far * op);

    float sd = -d;
    float edge = gauss(max(sd - 0.18 * uPpp, 0.0) / max(0.40 * uPpp, 0.7));
    if (edge > 0.01 && uRim0.z > 0.0) {
      vec2 q = mix(p - n * f.halfMin, uPinch.zw, 0.8);
      vec3 bodyC = vibrance(sample_wide(q, max(f.halfMin * 0.85, 6.0 * uPpp)), 10.0);
      float k = uRim0.z * edge * op * (1.0 - 0.92 * smoothstep(0.1, 0.8, far));
      c = mix(c, bodyC * 0.5, k);
    }

    float bandW = max(min(uLens0.y * 0.55, f.halfMin * 0.5), 2.0 * uPpp);
    float band = 1.0 - smoothstep(0.0, bandW, depth);
    vec3 toward = mix(vec3(0.0), vec3(1.0), uTintMeta.z);
    c = mix(c, toward, band * band * mix(0.05, 0.0, uTintMeta.z) * op);

    float rw = max(uRim0.y, 0.9);
    float line = gauss((sd - rw * 0.55) / (rw * 0.68));
    float soft = exp(-max(sd, 0.0) / (rw * 3.2));
    float profile = 0.55 * line + 0.45 * soft * (1.0 - 0.5 * uTintMeta.z);
    float halo = exp(-depth / max(2.0 * uPpp, 0.8)) * min(uRim1.x * 2.4, 0.6) * smoothstep(0.0, 0.5, far);
    float studioDir = (1.0 - 0.9 * uRim0.z) * pow(near, 1.6) + pow(far, 1.2);
    float cCos = dot(n, uCursorDir);
    float cFacing = clamp(cCos, 0.0, 1.0);
    float cAway = clamp(-cCos, 0.0, 1.0);
    float aimedDir = cFacing * cFacing * 0.9 + cAway * cAway * 0.55;
    float dir = mix(studioDir, aimedDir, clamp(uCursorMix, 0.0, 1.0) * 0.45);
    float key = uRim1.w + (1.0 - uRim1.w) * min(dir, 1.0);
    vec3 rimRgb = mix(vec3(1.0), min(vibrance(c, 1.4) * 1.5 + 0.15, vec3(1.0)), 0.25);
    float rimA = clamp(uRim0.x * (key * profile + dir * halo), 0.0, 1.0) * op;
    c = mix(c, rimRgb, rimA);

    c = mix(c, vec3(1.0), uRim1.z * op);

    if (uGlow.z > 0.001) {
      vec2 q = (p - uGlow.xy) / max(uGlow.w, 1.0);
      float w = uGlow.z * exp(-dot(q, q) * 1.6);
      c = mix(c, vec3(1.0), clamp(w * mix(0.42, 0.30, uTintMeta.z) + w * profile * 0.6, 0.0, 1.0) * op);
    }

    float fade = smoothstep(0.0, 0.25, op);
    float a = cov * fade;
    outCol = vec4(clamp(c, vec3(0.0), vec3(1.0)) * a, a) + under * (1.0 - a);
  }

  if (outCol.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 rgb = clamp(outCol.rgb + (dither / 255.0) * outCol.a, vec3(0.0), vec3(outCol.a));
  fragColor = vec4(rgb, outCol.a);
}
`;

export interface WebGl2RenderInput {
  material: "clear" | "tinted";
  preset?: GlassMaterialPreset;
  tintColor?: RgbaTuple | null;
  dpr: number;
  blur?: number;
  refractionLevel?: number;
  specularOpacity?: number;
  specularSaturation?: number;
  fuse?: number;
  initialDark?: boolean;
  adaptive?: boolean;
  pressAmount?: number;
  pressBend?: number;
  glow?: readonly [number, number, number] | null;
  cursorDir?: readonly [number, number] | null;
  cursorMix?: number;
  timeSec?: number;
  dtSec?: number;
  opacity?: number;
}

export interface WebGl2ShapeInput {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number | "capsule";
  tint?: RgbaTuple | null;
}

export interface WebGl2ClusterDraw {
  shapes: readonly WebGl2ShapeInput[];
  material: "clear" | "tinted";
  preset?: GlassMaterialPreset;
  tintColor?: RgbaTuple | null;
  fuse: number;
  pressAmount?: number;
  pressBend?: number;
  glow?: readonly [number, number, number] | null;
  opacity?: number;
}

export interface WebGl2FrameOpts {
  dpr: number;
  blur?: number;
  refractionLevel?: number;
  specularOpacity?: number;
  specularSaturation?: number;
  initialDark?: boolean;
  adaptive?: boolean;
  cursorDir?: readonly [number, number] | null;
  cursorMix?: number;
  timeSec?: number;
  dtSec?: number;
}

function activateProgram(gl: WebGL2RenderingContext, prog: WebGLProgram): void {
  const fn = gl.useProgram;
  fn.call(gl, prog);
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error("Failed to create WebGL2 shader");
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s) ?? "shader error";
    gl.deleteShader(s);
    throw new Error(log);
  }
  return s;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vsSrc: string,
  fsSrc: string
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error("Failed to create WebGL2 program");
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) ?? "link error";
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  return prog;
}

interface GlassUniforms {
  uBackdrop: WebGLUniformLocation | null;
  uSize: WebGLUniformLocation | null;
  uBounds: WebGLUniformLocation | null;
  uLight: WebGLUniformLocation | null;
  uCursorDir: WebGLUniformLocation | null;
  uCursorMix: WebGLUniformLocation | null;
  uPpp: WebGLUniformLocation | null;
  uMaxLod: WebGLUniformLocation | null;
  uShapeCount: WebGLUniformLocation | null;
  uShapePos: WebGLUniformLocation | null;
  uShapeCorner: WebGLUniformLocation | null;
  uShapeTint: WebGLUniformLocation | null;
  uTintMeta: WebGLUniformLocation | null;
  uLens0: WebGLUniformLocation | null;
  uLens1: WebGLUniformLocation | null;
  uFace: WebGLUniformLocation | null;
  uRim0: WebGLUniformLocation | null;
  uRim1: WebGLUniformLocation | null;
  uPinch: WebGLUniformLocation | null;
  uShadow: WebGLUniformLocation | null;
  uGlow: WebGLUniformLocation | null;
  uFuse: WebGLUniformLocation | null;
}

export function isWebGl2Supported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof WebGL2RenderingContext !== "undefined"
  );
}

export class WebGl2GlassRuntime {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  readonly maxDim: number;
  readonly vao: WebGLVertexArrayObject | null;
  readonly blurProg: WebGLProgram;
  readonly blurSrcLoc: WebGLUniformLocation | null;
  readonly blurLodLoc: WebGLUniformLocation | null;
  readonly glassProg: WebGLProgram;
  readonly u: GlassUniforms;
  readonly fbo: WebGLFramebuffer;
  private probeCanvas: HTMLCanvasElement | null = null;
  private probeCtx: CanvasRenderingContext2D | null = null;

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.canvas = canvas;
    this.gl = gl;
    this.maxDim = Math.max(1, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    this.vao = gl.createVertexArray();
    this.blurProg = linkProgram(gl, FULLSCREEN_VERT, BLUR_FRAG);
    this.blurSrcLoc = gl.getUniformLocation(this.blurProg, "uSrc");
    this.blurLodLoc = gl.getUniformLocation(this.blurProg, "uLod");
    this.glassProg = linkProgram(gl, GLASS_VERT, GLASS_FRAG);
    const loc = (name: string) => gl.getUniformLocation(this.glassProg, name);
    this.u = {
      uBackdrop: loc("uBackdrop"),
      uSize: loc("uSize"),
      uBounds: loc("uBounds"),
      uLight: loc("uLight"),
      uCursorDir: loc("uCursorDir"),
      uCursorMix: loc("uCursorMix"),
      uPpp: loc("uPpp"),
      uMaxLod: loc("uMaxLod"),
      uShapeCount: loc("uShapeCount"),
      uShapePos: loc("uShapePos[0]"),
      uShapeCorner: loc("uShapeCorner[0]"),
      uShapeTint: loc("uShapeTint[0]"),
      uTintMeta: loc("uTintMeta"),
      uLens0: loc("uLens0"),
      uLens1: loc("uLens1"),
      uFace: loc("uFace"),
      uRim0: loc("uRim0"),
      uRim1: loc("uRim1"),
      uPinch: loc("uPinch"),
      uShadow: loc("uShadow"),
      uGlow: loc("uGlow"),
      uFuse: loc("uFuse"),
    };
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error("Failed to create WebGL2 framebuffer");
    this.fbo = fbo;
  }

  sampleProbeStats(
    snapshot: HTMLCanvasElement,
    probeRectPx: readonly [number, number, number, number]
  ): [number, number] | null {
    if (!this.probeCanvas) {
      this.probeCanvas = document.createElement("canvas");
      this.probeCanvas.width = 8;
      this.probeCanvas.height = 8;
      this.probeCtx = this.probeCanvas.getContext("2d", {
        willReadFrequently: true,
      });
    }
    const ctx = this.probeCtx;
    if (!ctx) return null;
    const sx = clamp(probeRectPx[0], 0, snapshot.width);
    const sy = clamp(probeRectPx[1], 0, snapshot.height);
    const sw = Math.max(1, Math.min(snapshot.width - sx, probeRectPx[2] - sx));
    const sh = Math.max(1, Math.min(snapshot.height - sy, probeRectPx[3] - sy));
    ctx.drawImage(snapshot, sx, sy, sw, sh, 0, 0, 8, 8);
    const data = ctx.getImageData(0, 0, 8, 8).data;
    let m = 0;
    let m2 = 0;
    for (let i = 0; i < data.length; i += 4) {
      const l =
        (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
      m += l;
      m2 += l * l;
    }
    const n = 64;
    m /= n;
    return [m, Math.sqrt(Math.max(m2 / n - m * m, 0))];
  }

  createPress(): PressController {
    return new PressController();
  }

  createSurface(targetCanvas: HTMLCanvasElement): WebGl2GlassSurface {
    const ctx2d = targetCanvas.getContext("2d");
    if (!ctx2d) throw new Error("Failed to acquire 2D blit context");
    return new WebGl2GlassSurface(this, targetCanvas, ctx2d);
  }
}

export class WebGl2GlassSurface {
  private destroyed = false;
  private tex: WebGLTexture | null = null;
  private texW = 0;
  private texH = 0;
  private mips = 1;
  private hasBackdrop = false;
  private readonly adapt: AdaptState = createAdapt();
  private lastDarkness = 0;
  private readonly shapePos = new Float32Array(MAX_SHAPES_PER_CLUSTER * 4);
  private readonly shapeCorner = new Float32Array(MAX_SHAPES_PER_CLUSTER * 4);
  private readonly shapeTint = new Float32Array(MAX_SHAPES_PER_CLUSTER * 4);

  constructor(
    private readonly rt: WebGl2GlassRuntime,
    private readonly targetCanvas: HTMLCanvasElement,
    private readonly ctx2d: CanvasRenderingContext2D
  ) {}

  private ensureTexture(wIn: number, hIn: number) {
    const w = clamp(Math.round(wIn), 1, this.rt.maxDim);
    const h = clamp(Math.round(hIn), 1, this.rt.maxDim);
    if (this.tex && this.texW === w && this.texH === h) return;
    const gl = this.rt.gl;
    if (this.tex) gl.deleteTexture(this.tex);
    const tex = gl.createTexture();
    if (!tex) return;
    this.mips = Math.max(
      1,
      Math.min(MIPS, Math.floor(Math.log2(Math.max(w, h))) + 1)
    );
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR
    );
    gl.texStorage2D(gl.TEXTURE_2D, this.mips, gl.RGBA8, w, h);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.tex = tex;
    this.texW = w;
    this.texH = h;
    this.hasBackdrop = false;
  }

  uploadBackdrop(
    snapshotCanvas: HTMLCanvasElement,
    probeRectPx?: readonly [number, number, number, number] | null
  ) {
    if (this.destroyed) return;
    const sw = Math.max(1, snapshotCanvas.width);
    const sh = Math.max(1, snapshotCanvas.height);
    this.ensureTexture(sw, sh);
    if (!this.tex) return;

    const gl = this.rt.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      snapshotCanvas
    );

    // Build tent-filter mip chain identical to blur.wgsl
    gl.bindVertexArray(this.rt.vao);
    activateProgram(gl, this.rt.blurProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(this.rt.blurSrcLoc, 0);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rt.fbo);

    let mw = this.texW;
    let mh = this.texH;
    for (let k = 1; k < this.mips; k++) {
      mw = Math.max(1, mw >> 1);
      mh = Math.max(1, mh >> 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, k - 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, k - 1);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        this.tex,
        k
      );
      gl.viewport(0, 0, mw, mh);
      gl.uniform1i(this.rt.blurLodLoc, k - 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, this.mips - 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.hasBackdrop = true;

    if (
      probeRectPx &&
      probeRectPx[2] > probeRectPx[0] &&
      probeRectPx[3] > probeRectPx[1]
    ) {
      const stats = this.rt.sampleProbeStats(snapshotCanvas, probeRectPx);
      if (stats) {
        this.adapt.mean = stats[0];
        this.adapt.dev = stats[1];
        if (!this.adapt.known) {
          this.adapt.known = true;
          const targetDark = this.adapt.lastThemeDark
            ? stats[0] <= 0.78
            : stats[0] < 0.3;
          this.adapt.isDark = targetDark;
          this.adapt.dark.value = targetDark ? 1 : 0;
          this.adapt.dark.velocity = 0;
          this.adapt.dark.started = true;
        }
      }
    }
  }

  render(
    pixelWidth: number,
    pixelHeight: number,
    params: WebGl2RenderInput,
    shapes: readonly WebGl2ShapeInput[]
  ): { moving: boolean; darkness: number } {
    if (this.destroyed || shapes.length === 0) {
      return { moving: false, darkness: params.initialDark ? 1 : 0 };
    }
    return this.renderClusters(
      pixelWidth,
      pixelHeight,
      {
        dpr: params.dpr,
        blur: params.blur,
        refractionLevel: params.refractionLevel,
        specularOpacity: params.specularOpacity,
        specularSaturation: params.specularSaturation,
        initialDark: params.initialDark,
        adaptive: params.adaptive,
        cursorDir: params.cursorDir,
        cursorMix: params.cursorMix,
        timeSec: params.timeSec,
        dtSec: params.dtSec,
      },
      [
        {
          shapes,
          material: params.material,
          preset: params.preset,
          tintColor: params.tintColor,
          fuse: params.fuse ?? 0,
          pressAmount: params.pressAmount ?? 0,
          pressBend: params.pressBend ?? 0,
          glow: params.glow ?? null,
          opacity: params.opacity ?? 1,
        },
      ]
    );
  }

  renderClusters(
    pixelWidth: number,
    pixelHeight: number,
    options: WebGl2FrameOpts,
    clusters: readonly WebGl2ClusterDraw[]
  ): { moving: boolean; darkness: number } {
    const initialDark = Boolean(options.initialDark);
    if (
      this.destroyed ||
      clusters.length === 0 ||
      !this.tex ||
      !this.hasBackdrop
    ) {
      return { moving: false, darkness: this.lastDarkness };
    }

    const w = clamp(Math.round(pixelWidth), 1, this.rt.maxDim);
    const h = clamp(Math.round(pixelHeight), 1, this.rt.maxDim);
    const dt = clamp(options.dtSec ?? 1 / 60, 1 / 240, 0.05);
    const [darkness, shadowBoost, adaptMoving] = stepAdapt(
      this.adapt,
      options.adaptive !== false,
      initialDark,
      dt
    );
    this.lastDarkness = darkness;

    const glCanvas = this.rt.canvas;
    if (glCanvas.width < w || glCanvas.height < h) {
      glCanvas.width = Math.max(glCanvas.width, w);
      glCanvas.height = Math.max(glCanvas.height, h);
    }

    const gl = this.rt.gl;
    const u = this.rt.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, glCanvas.height - h, w, h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, glCanvas.height - h, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.bindVertexArray(this.rt.vao);
    activateProgram(gl, this.rt.glassProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(u.uBackdrop, 0);
    gl.uniform2f(u.uSize, w, h);
    gl.uniform2f(u.uLight, DEFAULT_LIGHT_DIR[0], DEFAULT_LIGHT_DIR[1]);

    const cd = options.cursorDir;
    const cx = cd && Number.isFinite(cd[0]) ? cd[0] : DEFAULT_LIGHT_DIR[0];
    const cy = cd && Number.isFinite(cd[1]) ? cd[1] : DEFAULT_LIGHT_DIR[1];
    gl.uniform2f(u.uCursorDir, cx, cy);
    gl.uniform1f(u.uCursorMix, clamp(options.cursorMix ?? 0, 0, 1));

    const ppp = Math.max(1, options.dpr);
    const blurScale = (options.blur ?? 0.35) / 0.35;
    const refK = Math.max(0, options.refractionLevel ?? 1);
    const spec = clamp((options.specularOpacity ?? 0.55) / 0.55, 0, 2.5);
    const satK = clamp((options.specularSaturation ?? 6) / 6, 0.35, 2);
    gl.uniform1f(u.uPpp, ppp);
    gl.uniform1f(u.uMaxLod, Math.max(0, this.mips - 1));

    for (let ci = 0; ci < clusters.length; ci++) {
      const cl = clusters[ci];
      const count = Math.min(cl.shapes.length, MAX_SHAPES_PER_CLUSTER);
      if (count === 0) continue;

      let mat: GlassMaterialPreset =
        cl.preset ??
        (cl.material === "tinted" ? MATERIAL_REGULAR : MATERIAL_CLEAR);
      if (!cl.preset && cl.tintColor && cl.tintColor[3] > 0.001) {
        mat = tintedMaterial(mat, cl.tintColor);
      }
      const defaultTint: RgbaTuple = mat.tint ?? [0, 0, 0, 0];

      let uMinX = Infinity;
      let uMinY = Infinity;
      let uMaxX = -Infinity;
      let uMaxY = -Infinity;

      for (let si = 0; si < count; si++) {
        const sh = cl.shapes[si];
        const [rx, ry, power] = resolveCorner(sh.radius, sh.width, sh.height);
        const scx = sh.x + sh.width * 0.5;
        const scy = sh.y + sh.height * 0.5;
        const tint = sh.tint ?? defaultTint;
        const o = si * 4;
        this.shapePos[o] = scx * ppp;
        this.shapePos[o + 1] = scy * ppp;
        this.shapePos[o + 2] = sh.width * 0.5 * ppp;
        this.shapePos[o + 3] = sh.height * 0.5 * ppp;
        this.shapeCorner[o] = rx * ppp;
        this.shapeCorner[o + 1] = ry * ppp;
        this.shapeCorner[o + 2] = power;
        this.shapeCorner[o + 3] = 0;
        this.shapeTint[o] = tint[0];
        this.shapeTint[o + 1] = tint[1];
        this.shapeTint[o + 2] = tint[2];
        this.shapeTint[o + 3] = tint[3];

        if (sh.x < uMinX) uMinX = sh.x;
        if (sh.y < uMinY) uMinY = sh.y;
        if (sh.x + sh.width > uMaxX) uMaxX = sh.x + sh.width;
        if (sh.y + sh.height > uMaxY) uMaxY = sh.y + sh.height;
      }

      const uw = uMaxX - uMinX;
      const uh = uMaxY - uMinY;
      if (uw <= 0 || uh <= 0) continue;

      const fuse = Math.max(0, cl.fuse);
      const pressAmount = cl.pressAmount ?? 0;
      const pressBend = cl.pressBend ?? 0;
      const opacity = clamp(cl.opacity ?? 1, 0, 1);
      const padPt = Math.max(
        24,
        mat.shadowRadius * 2.2 +
          Math.abs(mat.shadowY) +
          mat.outerRefraction * refK +
          fuse * 0.45 +
          8
      );
      const ox = (uMinX + uMaxX) * 0.5;
      const oy = (uMinY + uMaxY) * 0.5;
      const minDim = Math.max(20, Math.min(uw, uh));

      gl.uniform4f(
        u.uBounds,
        clamp((uMinX - padPt) * ppp, 0, w),
        clamp((uMinY - padPt) * ppp, 0, h),
        clamp((uMaxX + padPt) * ppp, 0, w),
        clamp((uMaxY + padPt) * ppp, 0, h)
      );
      gl.uniform1i(u.uShapeCount, count);
      gl.uniform4fv(u.uShapePos, this.shapePos.subarray(0, count * 4));
      gl.uniform4fv(u.uShapeCorner, this.shapeCorner.subarray(0, count * 4));
      gl.uniform4fv(u.uShapeTint, this.shapeTint.subarray(0, count * 4));

      gl.uniform4f(
        u.uTintMeta,
        mat.sideways,
        mat.cornerDispersion,
        darkness,
        mat.tintFollow
      );
      gl.uniform4f(
        u.uLens0,
        mat.refraction * refK * ppp,
        mat.depth * ppp,
        mat.outerRefraction * refK * ppp,
        mat.outerDepth * ppp
      );
      gl.uniform4f(
        u.uLens1,
        mat.dispersion * Math.min(satK, 1.5),
        Math.max(0, mat.blur * blurScale * ppp),
        mat.magnify + 0.04 * pressAmount,
        opacity
      );
      gl.uniform4f(
        u.uFace,
        lerp(mat.lightRange[0], mat.darkRange[0], darkness),
        lerp(mat.lightRange[1], mat.darkRange[1], darkness),
        1 + (mat.saturation - 1) * satK,
        pressBend
      );
      gl.uniform4f(
        u.uRim0,
        mat.rim * spec * lerp(1, 0.72, darkness),
        Math.max(0.8, mat.rimWidth * ppp),
        mat.darkEdge * lerp(1, 0.5, darkness),
        mat.lightSpill
      );
      gl.uniform4f(
        u.uRim1,
        mat.innerGlow * spec,
        mat.innerShadow,
        0.06 * pressAmount * (1 - 0.35 * darkness),
        mat.rimBase * lerp(1, 0.7, darkness)
      );
      gl.uniform4f(
        u.uPinch,
        mat.pinch * refK * ppp,
        mat.pinchWidth * ppp,
        ox * ppp,
        oy * ppp
      );
      gl.uniform4f(
        u.uShadow,
        (mat.shadow + shadowBoost * 0.14) *
          (1 + 0.35 * darkness) *
          (1 - 0.15 * pressAmount),
        mat.shadowRadius * ppp,
        mat.shadowY * ppp,
        mat.shadowTint
      );
      gl.uniform4f(
        u.uGlow,
        cl.glow ? cl.glow[0] * ppp : 0,
        cl.glow ? cl.glow[1] * ppp : 0,
        cl.glow ? cl.glow[2] : 0,
        Math.max(28 * ppp, minDim * 0.85 * ppp)
      );
      gl.uniform1f(u.uFuse, fuse * ppp);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.disable(gl.SCISSOR_TEST);

    // Blit rendered glass region to the widget's own 2D canvas
    if (this.targetCanvas.width !== w || this.targetCanvas.height !== h) {
      this.targetCanvas.width = w;
      this.targetCanvas.height = h;
    }
    this.ctx2d.clearRect(0, 0, w, h);
    this.ctx2d.drawImage(glCanvas, 0, 0, w, h, 0, 0, w, h);

    return { moving: adaptMoving, darkness };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.tex) {
      this.rt.gl.deleteTexture(this.tex);
      this.tex = null;
    }
  }
}
