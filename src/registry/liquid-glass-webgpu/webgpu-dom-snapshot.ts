// DOM backdrop snapshot renderer with CORS safety, video/canvas support, and dynamic detection.

export interface SnapshotOptions {
  left: number;
  top: number;
  width: number;
  height: number;
  dpr: number;
  exclude?: Iterable<Element>;
  onStale?: () => void;
}

export interface SnapshotResult {
  canvas: HTMLCanvasElement;
  hasDynamic: boolean;
}

const cleanCache = new WeakMap<
  CanvasImageSource,
  { key: string; ok: boolean }
>();
const imgCopies = new Map<string, HTMLImageElement>();
const svgCache = new Map<string, HTMLImageElement>();
const waitingImgs = new WeakMap<HTMLImageElement, Set<() => void>>();

function isVisibleColor(color: string): boolean {
  return (
    !!color &&
    color !== "transparent" &&
    !/rgba\(.*,\s*0\)$/.test(color) &&
    !/\/\s*0\)$/.test(color)
  );
}

function isCleanSource(src: CanvasImageSource, key = ""): boolean {
  const prev = cleanCache.get(src);
  if (prev && prev.key === key) return prev.ok;
  let ok = false;
  try {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(src, 0, 0, 1, 1);
      ctx.getImageData(0, 0, 1, 1);
      ok = true;
    }
  } catch {
    ok = false;
  }
  cleanCache.set(src, { key, ok });
  return ok;
}

function notifyOnLoad(img: HTMLImageElement, onStale?: () => void): boolean {
  if (img.complete) return img.naturalWidth > 0;
  if (!onStale) return false;
  let set = waitingImgs.get(img);
  if (!set) {
    set = new Set();
    waitingImgs.set(img, set);
    img.addEventListener(
      "load",
      () => {
        waitingImgs.delete(img);
        set?.forEach((cb) => {
          cb();
        });
      },
      { once: true }
    );
  }
  set.add(onStale);
  return false;
}

function corsImage(src: string): HTMLImageElement {
  let img = imgCopies.get(src);
  if (!img) {
    if (imgCopies.size > 160) imgCopies.clear();
    img = new Image();
    try {
      const u = new URL(src, location.href);
      if (
        u.protocol !== "data:" &&
        u.protocol !== "blob:" &&
        u.origin !== location.origin
      ) {
        img.crossOrigin = "anonymous";
      }
    } catch {
      // keep default
    }
    img.decoding = "async";
    img.src = src;
    imgCopies.set(src, img);
  }
  return img;
}

function svgImage(svg: SVGSVGElement): HTMLImageElement | null {
  try {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    if (!clone.getAttribute("xmlns")) {
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    }
    const color = getComputedStyle(svg).color;
    if (color) clone.style.color = color;
    clone.setAttribute("width", String(Math.max(1, rect.width)));
    clone.setAttribute("height", String(Math.max(1, rect.height)));
    const xml = new XMLSerializer().serializeToString(clone);
    const cached = svgCache.get(xml);
    if (cached) return cached;
    if (svgCache.size > 80) svgCache.clear();
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    svgCache.set(xml, img);
    return img;
  } catch {
    return null;
  }
}

function splitTop(text: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === sep && depth === 0) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function parseColorStops(
  tokens: string[]
): Array<{ color: string; pos?: number }> {
  const stops: Array<{ color: string; pos?: number }> = [];
  for (const tok of tokens) {
    const m = /^(.*?)\s+(-?[\d.]+%|-?[\d.]+px)\s*$/.exec(tok);
    if (m) {
      const p = m[2].endsWith("%") ? parseFloat(m[2]) / 100 : undefined;
      stops.push({ color: m[1].trim(), pos: p });
    } else {
      stops.push({ color: tok.trim() });
    }
  }
  return stops;
}

function applyStops(
  grad: CanvasGradient,
  stops: Array<{ color: string; pos?: number }>
) {
  if (stops.length === 0) return;
  const n = stops.length;
  for (let i = 0; i < n; i++) {
    const pos =
      stops[i].pos !== undefined
        ? Math.min(1, Math.max(0, stops[i].pos!))
        : n === 1
          ? 0
          : i / (n - 1);
    try {
      grad.addColorStop(pos, stops[i].color);
    } catch {
      // ignore unparseable stop
    }
  }
}

function paintGradient(
  ctx: CanvasRenderingContext2D,
  bgImage: string,
  x: number,
  y: number,
  w: number,
  h: number,
  onStale?: () => void
) {
  const layers = splitTop(bgImage, ",").reverse();
  for (const layer of layers) {
    if (layer.startsWith("url(")) {
      const urlMatch = /^url\(["']?(.*?)["']?\)$/.exec(layer);
      if (urlMatch) {
        const img = corsImage(urlMatch[1]);
        if (notifyOnLoad(img, onStale) && isCleanSource(img, img.src)) {
          const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          ctx.drawImage(img, x + (w - dw) * 0.5, y + (h - dh) * 0.5, dw, dh);
        }
      }
      continue;
    }

    if (layer.startsWith("linear-gradient(")) {
      const inner = layer.slice("linear-gradient(".length, -1);
      const parts = splitTop(inner, ",");
      let angleRad = Math.PI;
      let startIdx = 0;
      const firstRaw = parts[0] ?? "";
      const first = firstRaw.replace(/\bin\s+\S+/g, "").trim();
      if (
        first.endsWith("deg") ||
        first.startsWith("to ") ||
        first !== firstRaw
      ) {
        startIdx = 1;
        if (first.endsWith("deg")) {
          angleRad = (parseFloat(first) * Math.PI) / 180;
        } else if (first.startsWith("to ")) {
          const dir = first.slice(3).trim();
          const hasTop = dir.includes("top");
          const hasBottom = dir.includes("bottom");
          const hasLeft = dir.includes("left");
          const hasRight = dir.includes("right");
          const dx = hasRight ? 1 : hasLeft ? -1 : 0;
          const dy = hasBottom ? 1 : hasTop ? -1 : 0;
          angleRad = Math.atan2(dx, -dy);
        }
      }
      const sin = Math.sin(angleRad);
      const cos = -Math.cos(angleRad);
      const halfSpan = (Math.abs(sin * w) + Math.abs(cos * h)) * 0.5;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const g = ctx.createLinearGradient(
        cx - sin * halfSpan,
        cy - cos * halfSpan,
        cx + sin * halfSpan,
        cy + cos * halfSpan
      );
      applyStops(g, parseColorStops(parts.slice(startIdx)));
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      continue;
    }

    if (layer.startsWith("radial-gradient(")) {
      const inner = layer.slice("radial-gradient(".length, -1);
      const parts = splitTop(inner, ",");
      let startIdx = 0;
      let cx = x + w * 0.5;
      let cy = y + h * 0.5;
      const firstRaw = parts[0] ?? "";
      const first = firstRaw.replace(/\bin\s+\S+/g, "").trim();
      if (
        first.includes("at ") ||
        first.includes("circle") ||
        first.includes("ellipse") ||
        first.includes("closest") ||
        first.includes("farthest")
      ) {
        startIdx = 1;
        const atMatch = /at\s+(.+)$/.exec(first);
        if (atMatch) {
          const [px, py] = atMatch[1].trim().split(/\s+/);
          if (px?.endsWith("%")) cx = x + (w * parseFloat(px)) / 100;
          else if (px) cx = x + (parseFloat(px) || w * 0.5);
          if (py?.endsWith("%")) cy = y + (h * parseFloat(py)) / 100;
          else if (py) cy = y + (parseFloat(py) || h * 0.5);
        }
      }
      const r = Math.max(w, h) * 0.5;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, r));
      applyStops(g, parseColorStops(parts.slice(startIdx)));
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    }
  }
}

function readRadii(
  style: CSSStyleDeclaration,
  w: number,
  h: number
): [number, number, number, number] {
  const parse = (v: string) => {
    const tok = v.split(" ")[0] ?? "0";
    return tok.endsWith("%")
      ? (Math.min(w, h) * parseFloat(tok)) / 100
      : Math.max(0, parseFloat(tok) || 0);
  };
  return [
    parse(style.borderTopLeftRadius),
    parse(style.borderTopRightRadius),
    parse(style.borderBottomRightRadius),
    parse(style.borderBottomLeftRadius),
  ];
}

function resolvePageFallback(): string {
  const docBg = getComputedStyle(document.documentElement).backgroundColor;
  if (isVisibleColor(docBg)) return docBg;
  const bodyBg = document.body
    ? getComputedStyle(document.body).backgroundColor
    : "";
  if (isVisibleColor(bodyBg)) return bodyBg;
  return document.documentElement.classList.contains("dark")
    ? "#09090b"
    : "#ffffff";
}

function intersectsRect(
  a: DOMRect,
  l: number,
  t: number,
  r: number,
  b: number
) {
  return a.right > l && a.left < r && a.bottom > t && a.top < b;
}

export function captureDomSnapshot(
  target: HTMLCanvasElement,
  opts: SnapshotOptions
): SnapshotResult {
  const dpr = Math.max(1, opts.dpr);
  const pw = Math.max(1, Math.round(opts.width * dpr));
  const ph = Math.max(1, Math.round(opts.height * dpr));
  if (target.width !== pw || target.height !== ph) {
    target.width = pw;
    target.height = ph;
  }
  const ctx = target.getContext("2d", { alpha: false });
  if (!ctx) return { canvas: target, hasDynamic: false };

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = resolvePageFallback();
  ctx.fillRect(0, 0, opts.width, opts.height);

  const exclude = new Set<Element>(opts.exclude ?? []);
  const regL = opts.left;
  const regT = opts.top;
  const regR = regL + opts.width;
  const regB = regT + opts.height;
  let hasDynamic = false;

  const paintNodeContent = (
    el: Element,
    style: CSSStyleDeclaration,
    x: number,
    y: number,
    w: number,
    h: number,
    radii: [number, number, number, number],
    opacity: number,
    targetCtx: CanvasRenderingContext2D,
    drawX: number,
    drawY: number
  ) => {
    targetCtx.save();
    targetCtx.globalAlpha = opacity;

    const bg = style.backgroundColor;
    if (isVisibleColor(bg) && style.backgroundClip !== "text") {
      targetCtx.beginPath();
      targetCtx.roundRect(drawX, drawY, w, h, radii);
      targetCtx.fillStyle = bg;
      targetCtx.fill();
    }

    if (style.backgroundImage !== "none" && style.backgroundClip !== "text") {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.roundRect(drawX, drawY, w, h, radii);
      targetCtx.clip();
      paintGradient(
        targetCtx,
        style.backgroundImage,
        drawX,
        drawY,
        w,
        h,
        opts.onStale
      );
      targetCtx.restore();
    }

    if (el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0) {
      const src = isCleanSource(el, el.currentSrc)
        ? el
        : corsImage(el.currentSrc || el.src);
      if (
        src instanceof HTMLImageElement &&
        notifyOnLoad(src, opts.onStale) &&
        isCleanSource(src, src.src)
      ) {
        targetCtx.save();
        targetCtx.beginPath();
        targetCtx.roundRect(drawX, drawY, w, h, radii);
        targetCtx.clip();
        targetCtx.drawImage(src, drawX, drawY, w, h);
        targetCtx.restore();
      }
    } else if (
      el instanceof HTMLVideoElement &&
      el.readyState >= 2 &&
      el.videoWidth > 0 &&
      el.videoHeight > 0
    ) {
      if (!el.paused && !el.ended) hasDynamic = true;
      try {
        targetCtx.save();
        targetCtx.beginPath();
        targetCtx.roundRect(drawX, drawY, w, h, radii);
        targetCtx.clip();
        targetCtx.drawImage(el, drawX, drawY, w, h);
        targetCtx.restore();
      } catch {
        // cross-origin video
      }
    } else if (
      el instanceof HTMLCanvasElement &&
      el.width > 0 &&
      el.height > 0
    ) {
      hasDynamic = true;
      if (isCleanSource(el, `${el.width}x${el.height}`)) {
        targetCtx.drawImage(el, drawX, drawY, w, h);
      }
    } else if (el instanceof SVGSVGElement) {
      const img = svgImage(el);
      if (
        img &&
        notifyOnLoad(img, opts.onStale) &&
        isCleanSource(img, img.src)
      ) {
        targetCtx.drawImage(img, drawX, drawY, w, h);
      }
      targetCtx.restore();
      return;
    }

    const bw = parseFloat(style.borderTopWidth) || 0;
    if (bw > 0 && isVisibleColor(style.borderTopColor)) {
      targetCtx.strokeStyle = style.borderTopColor;
      targetCtx.lineWidth = bw;
      targetCtx.beginPath();
      targetCtx.roundRect(
        drawX + bw * 0.5,
        drawY + bw * 0.5,
        Math.max(0, w - bw),
        Math.max(0, h - bw),
        radii
      );
      targetCtx.stroke();
    }

    const clip =
      style.overflowX === "hidden" ||
      style.overflowX === "clip" ||
      style.overflowY === "hidden" ||
      style.overflowY === "clip";
    if (clip) {
      targetCtx.beginPath();
      targetCtx.roundRect(drawX, drawY, w, h, radii);
      targetCtx.clip();
    }

    const dxOffset = drawX - x;
    const dyOffset = drawY - y;
    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child as Element, opacity, targetCtx, dxOffset, dyOffset);
      } else if (child.nodeType === Node.TEXT_NODE) {
        const raw = child.textContent;
        if (!raw?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(child);
        const textRects = range.getClientRects();
        if (textRects.length === 0) continue;
        targetCtx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        targetCtx.fillStyle = style.color;
        targetCtx.textAlign = "left";
        targetCtx.textBaseline = "alphabetic";
        const m = targetCtx.measureText("Hg");
        const ascent =
          m.fontBoundingBoxAscent || parseFloat(style.fontSize) * 0.8;
        const descent =
          m.fontBoundingBoxDescent || parseFloat(style.fontSize) * 0.2;
        const txt = raw.replace(/\s+/g, " ").trim();
        const r0 = textRects[0];
        if (intersectsRect(r0, regL, regT, regR, regB)) {
          const baseline =
            r0.top -
            regT +
            dyOffset +
            (r0.height - (ascent + descent)) * 0.5 +
            ascent;
          targetCtx.fillText(txt, r0.left - regL + dxOffset, baseline);
        }
      }
    }

    targetCtx.restore();
  };

  const walk = (
    el: Element,
    parentOpacity: number,
    targetCtx: CanvasRenderingContext2D,
    offsetX = 0,
    offsetY = 0
  ) => {
    if (exclude.has(el)) return;
    if (
      el instanceof HTMLScriptElement ||
      el instanceof HTMLStyleElement ||
      el.hasAttribute("data-glass-overlay") ||
      el.hasAttribute("data-glass-plate") ||
      el.hasAttribute("data-glass-webgpu-canvas")
    ) {
      return;
    }

    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return;
    const rawOpacity = parseFloat(style.opacity);
    const opacity =
      parentOpacity *
      (Number.isFinite(rawOpacity) ? Math.min(1, Math.max(0, rawOpacity)) : 1);
    if (opacity <= 0.002) return;

    if (style.display === "contents") {
      for (let i = 0; i < el.children.length; i++) {
        walk(el.children[i], opacity, targetCtx, offsetX, offsetY);
      }
      return;
    }

    const rect = el.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      !intersectsRect(rect, regL, regT, regR, regB)
    ) {
      return;
    }

    const x = rect.left - regL;
    const y = rect.top - regT;
    const w = rect.width;
    const h = rect.height;
    const radii = readRadii(style, w, h);

    const maskImg = style.maskImage || style.webkitMaskImage;
    if (maskImg && maskImg !== "none") {
      const mw = Math.max(1, Math.round(w * dpr));
      const mh = Math.max(1, Math.round(h * dpr));
      const off = document.createElement("canvas");
      off.width = mw;
      off.height = mh;
      const octx = off.getContext("2d");
      if (octx) {
        octx.setTransform(dpr, 0, 0, dpr, 0, 0);
        paintNodeContent(el, style, x, y, w, h, radii, 1, octx, 0, 0);
        octx.globalCompositeOperation = "destination-in";
        paintGradient(octx, maskImg, 0, 0, w, h, opts.onStale);
        targetCtx.save();
        targetCtx.globalAlpha = opacity;
        targetCtx.drawImage(off, x + offsetX, y + offsetY, w, h);
        targetCtx.restore();
        return;
      }
    }

    paintNodeContent(
      el,
      style,
      x,
      y,
      w,
      h,
      radii,
      opacity,
      targetCtx,
      x + offsetX,
      y + offsetY
    );
  };

  if (document.body) {
    walk(document.body, 1, ctx);
  }
  ctx.restore();
  return { canvas: target, hasDynamic };
}
