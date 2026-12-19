// Exact WGSL shaders ported from rust-glass.

const COMMON_WGSL = /* wgsl */ `
struct Globals {
    size: vec2f,
    tex_size: vec2f,
    light: vec2f,
    time: f32,
    ppp: f32,
    quality: f32,
    cursor_mix: f32,
    cursor_dir: vec2f,
};

struct Mask {
    rect: vec4f,
    radius: vec2f,
    power: f32,
    invert: f32,
    feather: vec4f,
    parent: u32,
    pad0: u32,
    pad1: u32,
    pad2: u32,
};

@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage, read> masks: array<Mask>;
@group(0) @binding(2) var samp: sampler;

fn sd_squircle(p: vec2f, half: vec2f, r_in: vec2f, n: f32) -> vec3f {
    let r = max(min(r_in, half), vec2f(0.001));
    let s = select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0));
    let q = abs(p) - (half - r);
    if (q.x > 0.0 && q.y > 0.0) {
        let u = q / r;
        let l = pow(pow(u.x, n) + pow(u.y, n), 1.0 / n);
        let k = pow(l, 1.0 - n);
        let g = vec2f(pow(u.x, n - 1.0), pow(u.y, n - 1.0)) * k / r;
        let gl = max(length(g), 1e-5);
        return vec3f((l - 1.0) / gl, s * g / gl);
    }
    let e = q - r;
    if (e.x > e.y) {
        return vec3f(e.x, s.x, 0.0);
    }
    return vec3f(e.y, 0.0, s.y);
}

fn edge_aa(d: f32) -> f32 {
    return smoothstep(0.72, -0.72, d);
}

fn one_mask(index: u32, p: vec2f) -> f32 {
    let m = masks[index - 1u];
    let c = (m.rect.xy + m.rect.zw) * 0.5;
    let h = (m.rect.zw - m.rect.xy) * 0.5;
    let d = sd_squircle(p - c, h, m.radius, m.power).x;
    var a = edge_aa(d);
    if (m.invert > 0.5) {
        a = 1.0 - a;
    }
    let f = m.feather;
    if (f.x > 0.0) { a *= smoothstep(0.0, 1.0, (p.x - m.rect.x) / f.x); }
    if (f.y > 0.0) { a *= smoothstep(0.0, 1.0, (p.y - m.rect.y) / f.y); }
    if (f.z > 0.0) { a *= smoothstep(0.0, 1.0, (m.rect.z - p.x) / f.z); }
    if (f.w > 0.0) { a *= smoothstep(0.0, 1.0, (m.rect.w - p.y) / f.w); }
    return a;
}

fn mask_coverage(index: u32, p: vec2f) -> f32 {
    var a = 1.0;
    var i = index;
    for (var depth = 0; depth < 8 && i != 0u && a > 0.0; depth++) {
        a *= one_mask(i, p);
        i = masks[i - 1u].parent;
    }
    return a;
}

fn clip_coverage(clip: vec4f, p: vec2f) -> f32 {
    if (p.x < clip.x || p.y < clip.y || p.x > clip.z || p.y > clip.w) {
        return 0.0;
    }
    return 1.0;
}

fn luma(c: vec3f) -> f32 {
    return dot(c, vec3f(0.299, 0.587, 0.114));
}

fn quad_corner(vi: u32) -> vec2f {
    return vec2f(f32(vi & 1u), f32((vi >> 1u) & 1u));
}

fn to_ndc(p: vec2f) -> vec4f {
    let q = p / G.tex_size * 2.0 - 1.0;
    return vec4f(q.x, -q.y, 0.0, 1.0);
}
`;

export const GLASS_WGSL = /* wgsl */ `${COMMON_WGSL}
struct Glass {
    bounds: vec4f,
    clip: vec4f,
    tint: vec4f,
    shape_start: u32,
    shape_count: u32,
    mask: u32,
    fuse: f32,

    inner_amount: f32,
    inner_height: f32,
    outer_amount: f32,
    outer_height: f32,

    dispersion: f32,
    blur: f32,
    magnify: f32,
    opacity: f32,

    face_lo: f32,
    face_hi: f32,
    saturation: f32,
    light_bend: f32,

    rim: f32,
    rim_width: f32,
    dark_edge: f32,
    light_spill: f32,

    inner_glow: f32,
    inner_shadow: f32,
    brightness: f32,
    rim_base: f32,

    pinch: f32,
    pinch_width: f32,
    origin: vec2f,

    shadow: f32,
    shadow_radius: f32,
    shadow_y: f32,
    shadow_tint: f32,

    glow_pos: vec2f,
    glow: f32,
    glow_radius: f32,

    interior: vec4f,
};

struct GShape {
    center: vec2f,
    half: vec2f,
    radius: vec2f,
    power: f32,
    tint_a: f32,
    tint: vec4f,
};

@group(0) @binding(3) var<storage, read> glasses: array<Glass>;
@group(0) @binding(4) var<storage, read> gshapes: array<GShape>;
@group(1) @binding(0) var backdrop: texture_2d<f32>;

struct VOut {
    @builtin(position) pos: vec4f,
    @location(0) p: vec2f,
    @location(1) @interpolate(flat) i: u32,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
    let g = glasses[ii];
    let lo = max(g.bounds.xy, g.clip.xy);
    let hi = min(g.bounds.zw, g.clip.zw);
    var o: VOut;
    if (g.interior.z > g.interior.x) {
        let k = (vi / 2u) % 4u;
        let c = vec2f(f32(k == 1u || k == 2u), f32(k >= 2u));
        if (vi % 2u == 0u) {
            o.p = mix(lo, hi, c);
        } else {
            o.p = mix(g.interior.xy, g.interior.zw, c);
        }
    } else {
        o.p = mix(lo, hi, quad_corner(min(vi, 3u)));
    }
    o.pos = to_ndc(o.p);
    o.i = ii;
    return o;
}

struct Field {
    d: f32,
    n: vec2f,
    tint: vec4f,
    half: f32,
};

fn field(start: u32, count: u32, k: f32, p: vec2f) -> Field {
    let s0 = gshapes[start];
    let f0 = sd_squircle(p - s0.center, s0.half, s0.radius, s0.power);
    var f: Field;
    f.d = f0.x;
    f.n = f0.yz;
    f.tint = s0.tint;
    f.half = min(s0.half.x, s0.half.y);
    for (var i = 1u; i < count; i++) {
        let s = gshapes[start + i];
        let b = sd_squircle(p - s.center, s.half, s.radius, s.power);
        let kk = max(k, 0.001);
        let t = clamp(0.5 + 0.5 * (b.x - f.d) / kk, 0.0, 1.0);
        f.n = mix(b.yz, f.n, t);
        f.tint = mix(s.tint, f.tint, t);
        f.half = mix(min(s.half.x, s.half.y), f.half, t);
        f.d = mix(b.x, f.d, t) - kk * t * (1.0 - t);
    }
    f.n = f.n / max(length(f.n), 1e-4);
    return f;
}

fn field_d(start: u32, count: u32, k: f32, p: vec2f) -> f32 {
    let s0 = gshapes[start];
    var d = sd_squircle(p - s0.center, s0.half, s0.radius, s0.power).x;
    for (var i = 1u; i < count; i++) {
        let s = gshapes[start + i];
        let b = sd_squircle(p - s.center, s.half, s.radius, s.power).x;
        let kk = max(k, 0.001);
        let t = clamp(0.5 + 0.5 * (b - d) / kk, 0.0, 1.0);
        d = mix(b, d, t) - kk * t * (1.0 - t);
    }
    return d;
}

fn bevel(t: f32) -> f32 {
    let u = 1.0 - clamp(t, 0.0, 1.0);
    return 1.0 - sqrt(max(1.0 - u * u, 0.0));
}

fn lens(g: Glass, depth: f32, side: f32, w: f32) -> f32 {
    let wide = clamp(1.0 + 1.5 * w, 0.4, 3.0);
    var d = g.outer_amount * bevel(depth / max(g.outer_height, 0.5))
        - g.inner_amount * mix(1.0, side, g.tint.x) * bevel(depth / max(g.inner_height * wide, 0.5));
    if (g.pinch > 0.0) {
        let h = sin(3.14159265 * clamp(depth / max(g.pinch_width, 1.0), 0.0, 1.0));
        d += g.pinch * (1.0 + 0.3 * w) * mix(1.0, 1.0 - side, g.tint.x) * h * h;
    }
    return d;
}

fn gauss(x: f32) -> f32 {
    return exp(-x * x);
}

fn bicubic(uv: vec2f, lod: f32) -> vec3f {
    let dim = vec2f(textureDimensions(backdrop, i32(lod)));
    let x = uv * dim - 0.5;
    let f = fract(x);
    let i = floor(x);
    let w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
    let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
    let w3 = f * f * f / 6.0;
    let w2 = 1.0 - w0 - w1 - w3;
    let g0 = w0 + w1;
    let g1 = w2 + w3;
    let h0 = (i - 0.5 + w1 / g0) / dim;
    let h1 = (i + 1.5 + w3 / g1) / dim;
    let a = textureSampleLevel(backdrop, samp, vec2f(h0.x, h0.y), lod).rgb;
    let b = textureSampleLevel(backdrop, samp, vec2f(h1.x, h0.y), lod).rgb;
    let c = textureSampleLevel(backdrop, samp, vec2f(h0.x, h1.y), lod).rgb;
    let d = textureSampleLevel(backdrop, samp, vec2f(h1.x, h1.y), lod).rgb;
    return mix(mix(d, c, g0.x), mix(b, a, g0.x), g0.y);
}

fn sample_bg(p: vec2f, r: f32) -> vec3f {
    let q = clamp(p, vec2f(0.5), G.size - 0.5);
    let uv = q / G.tex_size;
    if (r < 0.35) {
        return textureSampleLevel(backdrop, samp, uv, 0.0).rgb;
    }
    let lod = clamp(log2(1.0 + r * 0.75), 0.0, 5.0);
    if (G.quality > 1.5) {
        return textureSampleLevel(backdrop, samp, uv, lod).rgb;
    }
    let l0 = floor(lod);
    let a = bicubic(uv, l0);
    if (lod - l0 < 0.02) {
        return a;
    }
    var first = a;
    if (l0 < 0.5) {
        first = textureSampleLevel(backdrop, samp, uv, 0.0).rgb;
    }
    return mix(first, bicubic(uv, min(l0 + 1.0, 5.0)), lod - l0);
}

fn sample_wide(p: vec2f, r: f32) -> vec3f {
    let q = clamp(p, vec2f(0.5), G.size - 0.5);
    let lod = clamp(round(log2(1.0 + r * 0.75)), 0.0, 5.0);
    if (G.quality > 1.5) {
        return textureSampleLevel(backdrop, samp, q / G.tex_size, lod).rgb;
    }
    return bicubic(q / G.tex_size, lod);
}

fn vibrance(c: vec3f, s: f32) -> vec3f {
    return max(mix(vec3f(luma(c)), c, s), vec3f(0.0));
}

@fragment
fn fs(in: VOut) -> @location(0) vec4f {
    let g = glasses[in.i];
    let p = in.p;
    return shade(g, p) * mask_coverage(g.mask, p) * clip_coverage(g.clip, p);
}

fn shade(g: Glass, p: vec2f) -> vec4f {
    let f = field(g.shape_start, g.shape_count, g.fuse, p);
    let d = f.d;
    let n = f.n;
    let cov = edge_aa(d);

    var under = vec4f(0.0);
    if (cov < 1.0 && g.shadow > 0.001) {
        let ds = field_d(g.shape_start, g.shape_count, g.fuse, p - vec2f(0.0, g.shadow_y));
        let soft = 1.0 / (1.0 + exp(ds / (g.shadow_radius * 0.38)));
        let contact = exp(-max(d, 0.0) / (1.2 * G.ppp)) * min(g.dark_edge, 0.3) * 0.30;
        let a = clamp(g.shadow * soft + contact * g.opacity, 0.0, 1.0);
        var rgb = vec3f(0.0);
        if (g.shadow_tint > 0.0 && a > 0.004 && G.quality < 1.5) {
            let q = p - n * (max(d, 0.0) + f.half * 0.95);
            let spread_px = max(f.half * 1.6, 10.0 * G.ppp);
            let bg = vibrance(sample_wide(mix(q, g.origin, 0.55), spread_px), 2.4);
            rgb = min(bg * bg * 1.05, vec3f(1.0)) * g.shadow_tint;
        }
        under = vec4f(rgb * a, a);
    }

    var out = under;
    if (cov > 0.0) {
        let depth = max(-d, 0.0);
        let op = g.opacity;

        let cb = cos(g.light_bend);
        let sb = sin(g.light_bend);
        let light = vec2f(G.light.x * cb - G.light.y * sb, G.light.x * sb + G.light.y * cb);
        let facing = dot(n, light);
        let near = max(facing, 0.0);
        let far = max(-facing, 0.0);

        let even = mix(1.0, -0.55, smoothstep(0.0, 0.5, far));
        let dispersion = g.dispersion * even * (1.0 - g.tint.y);
        let corner = g.dispersion * 2.0 * n.x * n.y * g.tint.y;
        let base = g.origin + (p - g.origin) / max(g.magnify, 0.05);
        let side = n.x * n.x * n.x * n.x;
        let shift = lens(g, depth, side, 0.0);
        let foot = abs(1.0 - lens(g, depth + 0.5, side, 0.0) + lens(g, max(depth - 0.5, 0.0), side, 0.0));
        var blur = g.blur * mix(0.45, 1.0, smoothstep(0.0, max(g.inner_height, 1.0), depth));

        var c: vec3f;
        let spread = abs(shift * dispersion) + abs(corner) * 4.0 * step(depth, max(g.pinch_width, g.inner_height));
        if (blur < 3.0 && (spread > 0.35 || foot > 1.3) && G.quality < 1.5) {
            var sum = vec3f(0.0);
            var wsum = vec3f(0.0);
            let rr = max(select(blur, 0.0, blur < 1.2), min(foot * 0.09, 2.0));
            let steps = select(8, 16, abs(corner) > 0.1);
            for (var i = 0; i < steps; i++) {
                let t = (f32(i) + 0.5) / f32(steps);
                let sub = (f32((i * 5 + 2) % steps) + 0.5) / f32(steps) - 0.5;
                let w = max(vec3f(1.0) - abs(vec3f(t) - vec3f(0.0, 0.5, 1.0)) * 1.9, vec3f(0.0));
                let hue = 1.0 - 2.0 * t;
                let k = lens(g, max(depth + sub, 0.0), side, corner * hue) * (1.0 + dispersion * hue) - sub;
                sum += sample_bg(base + n * k, rr) * w;
                wsum += w;
            }
            c = sum / wsum;
        } else {
            blur = max(blur, min((foot - 1.0) * 0.4, 6.0));
            if (spread > 0.35 && G.quality < 1.5) {
                c.r = sample_bg(base + n * shift * (1.0 + dispersion), blur).r;
                c.g = sample_bg(base + n * shift, blur).g;
                c.b = sample_bg(base + n * shift * (1.0 - dispersion), blur).b;
            } else {
                c = sample_bg(base + n * shift, blur);
            }
        }

        if (g.light_spill > 0.0 && G.quality < 1.5) {
            let e = g.light_spill * (1.0 - 0.5 * g.tint.z) * exp(-depth / max(g.inner_height * 0.8, 1.0));
            if (e > 0.008) {
                let q = p + n * (g.inner_height * 0.8 + 6.0 * G.ppp);
                c = mix(c, vibrance(sample_wide(q, 14.0 * G.ppp), 1.5), e);
            }
        }

        c = vibrance(c, mix(1.0, g.saturation, op));
        let lum = luma(c);
        let lo = mix(0.0, g.face_lo, op);
        let hi = mix(1.0, g.face_hi, op);
        c = vec3f(lo) + c * (hi - lo);

        let ta = f.tint.a * op;
        if (ta > 0.0) {
            let toned = f.tint.rgb * (0.86 + 0.26 * lum) + vec3f(0.05 * lum);
            c = mix(c, mix(f.tint.rgb, toned, g.tint.a), ta);
        }

        let body = max(min(f.half * 0.95, 34.0 * G.ppp), 1.0);
        let e = 1.0 - smoothstep(0.0, body, depth);
        c = c * (1.0 - g.inner_shadow * e * e * near * op);
        c = mix(c, vec3f(1.0), g.inner_glow * e * e * far * op);

        let sd = -d;
        let edge = gauss(max(sd - 0.18 * G.ppp, 0.0) / max(0.40 * G.ppp, 0.7));
        if (edge > 0.01 && g.dark_edge > 0.0) {
            let q = mix(p - n * f.half, g.origin, 0.8);
            let body_c = vibrance(sample_wide(q, max(f.half * 0.85, 6.0 * G.ppp)), 10.0);
            let k = g.dark_edge * edge * op * (1.0 - 0.92 * smoothstep(0.1, 0.8, far));
            c = mix(c, body_c * 0.5, k);
        }

        let band_w = max(min(g.inner_height * 0.55, f.half * 0.5), 2.0 * G.ppp);
        let band = 1.0 - smoothstep(0.0, band_w, depth);
        let toward = mix(vec3f(0.0), vec3f(1.0), g.tint.z);
        c = mix(c, toward, band * band * mix(0.05, 0.0, g.tint.z) * op);

        let rw = max(g.rim_width, 0.9);
        let line = gauss((sd - rw * 0.55) / (rw * 0.68));
        let soft = exp(-max(sd, 0.0) / (rw * 3.2));
        let profile = 0.55 * line + 0.45 * soft * (1.0 - 0.5 * g.tint.z);
        let halo = exp(-depth / max(2.0 * G.ppp, 0.8)) * min(g.inner_glow * 2.4, 0.6) * smoothstep(0.0, 0.5, far);
        let studio_dir = (1.0 - 0.9 * g.dark_edge) * pow(near, 1.6) + pow(far, 1.2);
        let c_cos = dot(n, G.cursor_dir);
        let c_facing = clamp(c_cos, 0.0, 1.0);
        let c_away = clamp(-c_cos, 0.0, 1.0);
        let aimed_dir = c_facing * c_facing * 0.9 + c_away * c_away * 0.55;
        let dir = mix(studio_dir, aimed_dir, clamp(G.cursor_mix, 0.0, 1.0) * 0.45);
        let key = g.rim_base + (1.0 - g.rim_base) * min(dir, 1.0);
        let rim_rgb = mix(vec3f(1.0), min(vibrance(c, 1.4) * 1.5 + 0.15, vec3f(1.0)), 0.25);
        let rim_a = clamp(g.rim * (key * profile + dir * halo), 0.0, 1.0) * op;
        c = mix(c, rim_rgb, rim_a);

        c = mix(c, vec3f(1.0), g.brightness * op);

        if (g.glow > 0.001) {
            let q = (p - g.glow_pos) / max(g.glow_radius, 1.0);
            let w = g.glow * exp(-dot(q, q) * 1.6);
            c = mix(c, vec3f(1.0), clamp(w * mix(0.42, 0.30, g.tint.z) + w * profile * 0.6, 0.0, 1.0) * op);
        }

        let fade = smoothstep(0.0, 0.25, op);
        let a = cov * fade;
        out = vec4f(clamp(c, vec3f(0.0), vec3f(1.0)) * a, a) + under * (1.0 - a);
    }

    return out;
}
`;

export const BLUR_WGSL = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;

struct VOut {
    @builtin(position) pos: vec4f,
    @location(0) uv: vec2f,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VOut {
    let c = vec2f(f32((vi << 1u) & 2u), f32(vi & 2u));
    var o: VOut;
    o.pos = vec4f(c * 2.0 - 1.0, 0.0, 1.0);
    o.uv = vec2f(c.x, 1.0 - c.y);
    return o;
}

@fragment
fn fs(in: VOut) -> @location(0) vec4f {
    let px = 1.0 / vec2f(textureDimensions(src));
    var c = textureSampleLevel(src, s, in.uv, 0.0) * 4.0;
    c += textureSampleLevel(src, s, in.uv + px * vec2f(-1.0, -1.0), 0.0);
    c += textureSampleLevel(src, s, in.uv + px * vec2f(1.0, -1.0), 0.0);
    c += textureSampleLevel(src, s, in.uv + px * vec2f(-1.0, 1.0), 0.0);
    c += textureSampleLevel(src, s, in.uv + px * vec2f(1.0, 1.0), 0.0);
    return c / 8.0;
}

@fragment
fn present_overlay(in: VOut) -> @location(0) vec4f {
    let p = in.pos.xy;
    let c = textureLoad(src, vec2i(p), 0);
    if (c.a <= 0.001) {
        return vec4f(0.0);
    }
    let n = fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))) - 0.5;
    let rgb = clamp(c.rgb + (n / 255.0) * c.a, vec3f(0.0), vec3f(c.a));
    return vec4f(rgb, c.a);
}
`;

export const STATS_WGSL = /* wgsl */ `
struct Probe {
    rect: vec4f,
};

struct Stat {
    mean: f32,
    dev: f32,
};

struct Info {
    tex_size: vec2f,
    size: vec2f,
    first: u32,
    pad0: u32,
    pad1: u32,
    pad2: u32,
};

@group(0) @binding(0) var<storage, read> probes: array<Probe>;
@group(0) @binding(1) var<storage, read_write> stats: array<Stat>;
@group(0) @binding(2) var backdrop: texture_2d<f32>;
@group(0) @binding(3) var samp: sampler;
@group(0) @binding(4) var<uniform> info: Info;

const N: i32 = 8;

@compute @workgroup_size(1)
fn main(@builtin(workgroup_id) id: vec3u) {
    let i = info.first + id.x;
    let r = probes[i].rect;
    let size = max(r.zw - r.xy, vec2f(1.0));
    let lod = clamp(log2(max(size.x, size.y) / f32(N)), 0.0, 4.0);
    var m = 0.0;
    var m2 = 0.0;
    for (var y = 0; y < N; y++) {
        for (var x = 0; x < N; x++) {
            let t = (vec2f(f32(x), f32(y)) + 0.5) / f32(N);
            let p = clamp(mix(r.xy, r.zw, t), vec2f(0.5), info.size - 0.5);
            let c = textureSampleLevel(backdrop, samp, p / info.tex_size, lod).rgb;
            let l = dot(c, vec3f(0.299, 0.587, 0.114));
            m += l;
            m2 += l * l;
        }
    }
    let k = f32(N * N);
    m /= k;
    stats[i] = Stat(m, sqrt(max(m2 / k - m * m, 0.0)));
}
`;
