// Pure-TypeScript WebGPU runtime driving rust-glass WGSL shaders (zero WASM / zero @webgpu/types).

import {
  isWebGl2Supported,
  WebGl2GlassRuntime,
  type WebGl2GlassSurface,
} from "@/registry/liquid-glass-webgpu/webgl2-engine";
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
import {
  BLUR_WGSL,
  GLASS_WGSL,
  STATS_WGSL,
} from "@/registry/liquid-glass-webgpu/webgpu-shaders";

const MIPS = 6;
const SCENE_FORMAT = "rgba8unorm";
const STAT_CAP = 16;
const MAX_GLASS = 32;
const MAX_SHAPES = 64;

const BUF_MAP_READ = 0x0001;
const BUF_COPY_SRC = 0x0004;
const BUF_COPY_DST = 0x0008;
const BUF_UNIFORM = 0x0040;
const BUF_STORAGE = 0x0080;

const TEX_COPY_DST = 0x02;
const TEX_BINDING = 0x04;
const TEX_RENDER = 0x10;

const STAGE_VERT = 0x1;
const STAGE_FRAG = 0x2;
const STAGE_COMP = 0x4;

interface WgpuBuffer {
  mapAsync(mode: number, offset?: number, size?: number): Promise<void>;
  getMappedRange(offset?: number, size?: number): ArrayBuffer;
  unmap(): void;
  destroy(): void;
}
type WgpuTextureView = object;
interface WgpuTexture {
  createView(desc?: Record<string, unknown>): WgpuTextureView;
  destroy(): void;
}
type WgpuSampler = object;
type WgpuBindGroupLayout = object;
type WgpuBindGroup = object;
type WgpuPipelineLayout = object;
type WgpuShaderModule = object;
type WgpuRenderPipeline = object;
type WgpuComputePipeline = object;
interface WgpuRenderPass {
  setPipeline(p: WgpuRenderPipeline): void;
  setBindGroup(i: number, bg: WgpuBindGroup): void;
  draw(vc: number, ic?: number): void;
  end(): void;
}
interface WgpuComputePass {
  setPipeline(p: WgpuComputePipeline): void;
  setBindGroup(i: number, bg: WgpuBindGroup): void;
  dispatchWorkgroups(x: number, y?: number, z?: number): void;
  end(): void;
}
interface WgpuCommandEncoder {
  beginRenderPass(desc: Record<string, unknown>): WgpuRenderPass;
  beginComputePass(desc?: Record<string, unknown>): WgpuComputePass;
  copyBufferToBuffer(
    src: WgpuBuffer,
    srcOffset: number,
    dst: WgpuBuffer,
    dstOffset: number,
    size: number
  ): void;
  finish(): unknown;
}
interface WgpuQueue {
  writeBuffer(buf: WgpuBuffer, offset: number, data: ArrayBufferView): void;
  copyExternalImageToTexture(
    src: {
      source: HTMLCanvasElement;
      origin?: [number, number];
      flipY?: boolean;
    },
    dst: {
      texture: WgpuTexture;
      mipLevel?: number;
      origin?: [number, number, number];
      premultipliedAlpha?: boolean;
    },
    size: [number, number]
  ): void;
  submit(cmds: unknown[]): void;
}
interface WgpuDevice {
  queue: WgpuQueue;
  limits: { maxTextureDimension2D?: number };
  createSampler(desc: Record<string, unknown>): WgpuSampler;
  createShaderModule(desc: { label?: string; code: string }): WgpuShaderModule;
  createBindGroupLayout(desc: Record<string, unknown>): WgpuBindGroupLayout;
  createPipelineLayout(desc: Record<string, unknown>): WgpuPipelineLayout;
  createRenderPipeline(desc: Record<string, unknown>): WgpuRenderPipeline;
  createComputePipeline(desc: Record<string, unknown>): WgpuComputePipeline;
  createBuffer(desc: {
    label?: string;
    size: number;
    usage: number;
  }): WgpuBuffer;
  createTexture(desc: Record<string, unknown>): WgpuTexture;
  createBindGroup(desc: Record<string, unknown>): WgpuBindGroup;
  createCommandEncoder(desc?: Record<string, unknown>): WgpuCommandEncoder;
  lost?: Promise<unknown>;
}
interface WgpuAdapter {
  requestDevice(desc?: Record<string, unknown>): Promise<WgpuDevice | null>;
}
interface WgpuCanvasContext {
  configure(desc: Record<string, unknown>): void;
  getCurrentTexture(): WgpuTexture;
  unconfigure?(): void;
}
interface WgpuNavigator {
  gpu?: {
    requestAdapter?: (
      opts?: Record<string, unknown>
    ) => Promise<WgpuAdapter | null>;
    getPreferredCanvasFormat?: () => string;
  };
}

export type GlassMaterialKind = "clear" | "tinted";

export interface GlassShapeInput {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number | "capsule";
  tint?: RgbaTuple | null;
}

export interface GlassRenderParams {
  material: GlassMaterialKind;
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

export interface GlassClusterDrawInput {
  shapes: readonly GlassShapeInput[];
  material: GlassMaterialKind;
  preset?: GlassMaterialPreset;
  tintColor?: RgbaTuple | null;
  fuse: number;
  pressAmount?: number;
  pressBend?: number;
  glow?: readonly [number, number, number] | null;
  opacity?: number;
}

export interface GlassFrameOptions {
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

export interface GlassRenderResult {
  moving: boolean;
  darkness: number;
}

export function isWebGpuSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean((navigator as unknown as WgpuNavigator).gpu?.requestAdapter)
  );
}

export function isGlassGpuSupported(): boolean {
  return isWebGpuSupported() || isWebGl2Supported();
}

export type AnyGlassRuntime = GlassRuntime | WebGl2GlassRuntime;
export type AnyGlassSurface = GlassSurfaceController | WebGl2GlassSurface;

interface SurfaceTargets {
  width: number;
  height: number;
  mips: number;
  backdrop: WgpuTexture;
  mipViews: WgpuTextureView[];
  mipGroups: WgpuBindGroup[];
  backdropGroup: WgpuBindGroup;
  statsGroup: WgpuBindGroup;
  scene: WgpuTexture;
  sceneView: WgpuTextureView;
  presentGroup: WgpuBindGroup;
  hasBackdrop: boolean;
}

const PREMULTIPLIED_BLEND = {
  color: {
    srcFactor: "one",
    dstFactor: "one-minus-src-alpha",
    operation: "add",
  },
  alpha: {
    srcFactor: "one",
    dstFactor: "one-minus-src-alpha",
    operation: "add",
  },
};

const REPLACE_BLEND = {
  color: { srcFactor: "one", dstFactor: "zero", operation: "add" },
  alpha: { srcFactor: "one", dstFactor: "zero", operation: "add" },
};

export class GlassRuntime {
  readonly device: WgpuDevice;
  readonly maxDim: number;
  readonly preferredFormat: string;
  readonly sampler: WgpuSampler;
  readonly glassLayout: WgpuBindGroupLayout;
  readonly backdropLayout: WgpuBindGroupLayout;
  readonly blurLayout: WgpuBindGroupLayout;
  readonly statsLayout: WgpuBindGroupLayout;
  readonly blurPipe: WgpuRenderPipeline;
  readonly glassPipe: WgpuRenderPipeline;
  readonly statsPipe: WgpuComputePipeline;
  private readonly blurMod: WgpuShaderModule;
  private readonly presentPipes = new Map<string, WgpuRenderPipeline>();

  constructor(device: WgpuDevice, preferredFormat: string) {
    this.device = device;
    this.maxDim = Math.max(1, device.limits?.maxTextureDimension2D ?? 8192);
    this.preferredFormat = preferredFormat;

    this.sampler = device.createSampler({
      label: "glass-sampler",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
      addressModeW: "clamp-to-edge",
      magFilter: "linear",
      minFilter: "linear",
      mipmapFilter: "linear",
    });

    const glassMod = device.createShaderModule({
      label: "glass",
      code: GLASS_WGSL,
    });
    this.blurMod = device.createShaderModule({
      label: "blur",
      code: BLUR_WGSL,
    });
    const statsMod = device.createShaderModule({
      label: "stats",
      code: STATS_WGSL,
    });

    const vf = STAGE_VERT | STAGE_FRAG;
    this.glassLayout = device.createBindGroupLayout({
      label: "glass-base",
      entries: [
        { binding: 0, visibility: vf, buffer: { type: "uniform" } },
        { binding: 1, visibility: vf, buffer: { type: "read-only-storage" } },
        { binding: 2, visibility: STAGE_FRAG, sampler: { type: "filtering" } },
        { binding: 3, visibility: vf, buffer: { type: "read-only-storage" } },
        { binding: 4, visibility: vf, buffer: { type: "read-only-storage" } },
      ],
    });
    this.backdropLayout = device.createBindGroupLayout({
      label: "glass-backdrop",
      entries: [
        {
          binding: 0,
          visibility: STAGE_FRAG,
          texture: { sampleType: "float", viewDimension: "2d" },
        },
      ],
    });
    this.blurLayout = device.createBindGroupLayout({
      label: "blur-layout",
      entries: [
        {
          binding: 0,
          visibility: STAGE_FRAG,
          texture: { sampleType: "float", viewDimension: "2d" },
        },
        { binding: 1, visibility: STAGE_FRAG, sampler: { type: "filtering" } },
      ],
    });
    this.statsLayout = device.createBindGroupLayout({
      label: "stats-layout",
      entries: [
        {
          binding: 0,
          visibility: STAGE_COMP,
          buffer: { type: "read-only-storage" },
        },
        { binding: 1, visibility: STAGE_COMP, buffer: { type: "storage" } },
        {
          binding: 2,
          visibility: STAGE_COMP,
          texture: { sampleType: "float", viewDimension: "2d" },
        },
        { binding: 3, visibility: STAGE_COMP, sampler: { type: "filtering" } },
        { binding: 4, visibility: STAGE_COMP, buffer: { type: "uniform" } },
      ],
    });

    this.blurPipe = device.createRenderPipeline({
      label: "blur-mip",
      layout: device.createPipelineLayout({
        bindGroupLayouts: [this.blurLayout],
      }),
      vertex: { module: this.blurMod, entryPoint: "vs" },
      fragment: {
        module: this.blurMod,
        entryPoint: "fs",
        targets: [{ format: SCENE_FORMAT, blend: REPLACE_BLEND }],
      },
      primitive: { topology: "triangle-list" },
    });

    this.glassPipe = device.createRenderPipeline({
      label: "glass",
      layout: device.createPipelineLayout({
        bindGroupLayouts: [this.glassLayout, this.backdropLayout],
      }),
      vertex: { module: glassMod, entryPoint: "vs" },
      fragment: {
        module: glassMod,
        entryPoint: "fs",
        targets: [{ format: SCENE_FORMAT, blend: PREMULTIPLIED_BLEND }],
      },
      primitive: { topology: "triangle-strip" },
    });

    this.statsPipe = device.createComputePipeline({
      label: "stats",
      layout: device.createPipelineLayout({
        bindGroupLayouts: [this.statsLayout],
      }),
      compute: { module: statsMod, entryPoint: "main" },
    });

    this.getPresentPipe(preferredFormat);
  }

  getPresentPipe(format: string): WgpuRenderPipeline {
    let pipe = this.presentPipes.get(format);
    if (!pipe) {
      pipe = this.device.createRenderPipeline({
        label: "present-overlay",
        layout: this.device.createPipelineLayout({
          bindGroupLayouts: [this.blurLayout],
        }),
        vertex: { module: this.blurMod, entryPoint: "vs" },
        fragment: {
          module: this.blurMod,
          entryPoint: "present_overlay",
          targets: [{ format, blend: REPLACE_BLEND }],
        },
        primitive: { topology: "triangle-list" },
      });
      this.presentPipes.set(format, pipe);
    }
    return pipe;
  }

  createPress(): PressController {
    return new PressController();
  }

  createSurface(canvas: HTMLCanvasElement): GlassSurfaceController {
    const ctx = canvas.getContext(
      "webgpu"
    ) as unknown as WgpuCanvasContext | null;
    if (!ctx) throw new Error("Failed to acquire WebGPU canvas context");
    return new GlassSurfaceController(this, ctx);
  }
}

export class GlassSurfaceController {
  private destroyed = false;
  private targets: SurfaceTargets | null = null;
  private readonly format: string;
  private readonly globalsBuf: WgpuBuffer;
  private readonly masksBuf: WgpuBuffer;
  private readonly glassesBuf: WgpuBuffer;
  private readonly gshapesBuf: WgpuBuffer;
  private readonly probesBuf: WgpuBuffer;
  private readonly statsBuf: WgpuBuffer;
  private readonly infoBuf: WgpuBuffer;
  private readonly readBuf: WgpuBuffer;
  private readonly baseGroup: WgpuBindGroup;
  private readState = 0; // 0 idle, 1 mapping, 2 ready, 3 failed
  private readonly adapt: AdaptState = createAdapt();
  private lastDarkness = 0;

  private readonly globalsData = new Float32Array(12);
  private readonly probeData = new Float32Array(4);
  private readonly infoAb = new ArrayBuffer(32);
  private readonly infoF32 = new Float32Array(this.infoAb);
  private readonly infoU32 = new Uint32Array(this.infoAb);
  private readonly glassesAb = new ArrayBuffer(MAX_GLASS * 208);
  private readonly glassesF32 = new Float32Array(this.glassesAb);
  private readonly glassesU32 = new Uint32Array(this.glassesAb);
  private readonly gshapesData = new Float32Array(MAX_SHAPES * 12);

  constructor(
    private readonly rt: GlassRuntime,
    private readonly ctx: WgpuCanvasContext
  ) {
    const dev = rt.device;
    this.format = rt.preferredFormat;
    this.globalsBuf = dev.createBuffer({
      label: "globals",
      size: 48,
      usage: BUF_UNIFORM | BUF_COPY_DST,
    });
    this.masksBuf = dev.createBuffer({
      label: "masks",
      size: 64,
      usage: BUF_STORAGE | BUF_COPY_DST,
    });
    dev.queue.writeBuffer(this.masksBuf, 0, new Float32Array(16));
    this.glassesBuf = dev.createBuffer({
      label: "glasses",
      size: MAX_GLASS * 208,
      usage: BUF_STORAGE | BUF_COPY_DST,
    });
    this.gshapesBuf = dev.createBuffer({
      label: "gshapes",
      size: MAX_SHAPES * 48,
      usage: BUF_STORAGE | BUF_COPY_DST,
    });
    this.probesBuf = dev.createBuffer({
      label: "probes",
      size: STAT_CAP * 16,
      usage: BUF_STORAGE | BUF_COPY_DST,
    });
    this.statsBuf = dev.createBuffer({
      label: "stats",
      size: STAT_CAP * 8,
      usage: BUF_STORAGE | BUF_COPY_SRC,
    });
    this.infoBuf = dev.createBuffer({
      label: "stat-info",
      size: 32,
      usage: BUF_UNIFORM | BUF_COPY_DST,
    });
    this.readBuf = dev.createBuffer({
      label: "stat-read",
      size: STAT_CAP * 8,
      usage: BUF_MAP_READ | BUF_COPY_DST,
    });

    this.baseGroup = dev.createBindGroup({
      label: "glass-base-bg",
      layout: rt.glassLayout,
      entries: [
        { binding: 0, resource: { buffer: this.globalsBuf } },
        { binding: 1, resource: { buffer: this.masksBuf } },
        { binding: 2, resource: rt.sampler },
        { binding: 3, resource: { buffer: this.glassesBuf } },
        { binding: 4, resource: { buffer: this.gshapesBuf } },
      ],
    });
  }

  private ensureTargets(wIn: number, hIn: number): SurfaceTargets | null {
    const w = clamp(Math.round(wIn), 1, this.rt.maxDim);
    const h = clamp(Math.round(hIn), 1, this.rt.maxDim);
    if (this.targets && this.targets.width === w && this.targets.height === h) {
      return this.targets;
    }
    this.targets?.backdrop.destroy();
    this.targets?.scene.destroy();

    const dev = this.rt.device;
    this.ctx.configure({
      device: dev,
      format: this.format,
      alphaMode: "premultiplied",
    });

    const mips = Math.max(
      1,
      Math.min(MIPS, Math.floor(Math.log2(Math.max(w, h))) + 1)
    );
    const backdrop = dev.createTexture({
      label: "backdrop",
      size: [w, h, 1],
      mipLevelCount: mips,
      sampleCount: 1,
      dimension: "2d",
      format: SCENE_FORMAT,
      usage: TEX_COPY_DST | TEX_BINDING | TEX_RENDER,
    });

    const mipViews: WgpuTextureView[] = [];
    const mipGroups: WgpuBindGroup[] = [];
    for (let k = 0; k < mips; k++) {
      const view = backdrop.createView({ baseMipLevel: k, mipLevelCount: 1 });
      mipViews.push(view);
      mipGroups.push(
        dev.createBindGroup({
          label: "mip-bg",
          layout: this.rt.blurLayout,
          entries: [
            { binding: 0, resource: view },
            { binding: 1, resource: this.rt.sampler },
          ],
        })
      );
    }

    const fullView = backdrop.createView();
    const backdropGroup = dev.createBindGroup({
      label: "backdrop-bg",
      layout: this.rt.backdropLayout,
      entries: [{ binding: 0, resource: fullView }],
    });
    const statsGroup = dev.createBindGroup({
      label: "stats-bg",
      layout: this.rt.statsLayout,
      entries: [
        { binding: 0, resource: { buffer: this.probesBuf } },
        { binding: 1, resource: { buffer: this.statsBuf } },
        { binding: 2, resource: mipViews[0] },
        { binding: 3, resource: this.rt.sampler },
        { binding: 4, resource: { buffer: this.infoBuf } },
      ],
    });

    const scene = dev.createTexture({
      label: "glass-scene",
      size: [w, h, 1],
      mipLevelCount: 1,
      sampleCount: 1,
      dimension: "2d",
      format: SCENE_FORMAT,
      usage: TEX_RENDER | TEX_BINDING,
    });
    const sceneView = scene.createView();
    const presentGroup = dev.createBindGroup({
      label: "present-bg",
      layout: this.rt.blurLayout,
      entries: [
        { binding: 0, resource: sceneView },
        { binding: 1, resource: this.rt.sampler },
      ],
    });

    this.targets = {
      width: w,
      height: h,
      mips,
      backdrop,
      mipViews,
      mipGroups,
      backdropGroup,
      statsGroup,
      scene,
      sceneView,
      presentGroup,
      hasBackdrop: false,
    };
    return this.targets;
  }

  uploadBackdrop(
    snapshotCanvas: HTMLCanvasElement,
    probeRectPx?: readonly [number, number, number, number] | null
  ) {
    if (this.destroyed) return;
    const sw = Math.max(1, snapshotCanvas.width);
    const sh = Math.max(1, snapshotCanvas.height);
    const t = this.ensureTargets(sw, sh);
    if (!t) return;
    const dev = this.rt.device;
    const cw = Math.min(t.width, sw);
    const ch = Math.min(t.height, sh);
    dev.queue.copyExternalImageToTexture(
      { source: snapshotCanvas, origin: [0, 0], flipY: false },
      {
        texture: t.backdrop,
        mipLevel: 0,
        origin: [0, 0, 0],
        premultipliedAlpha: true,
      },
      [cw, ch]
    );
    t.hasBackdrop = true;

    const enc = dev.createCommandEncoder({ label: "backdrop-mips" });
    for (let k = 1; k < t.mips; k++) {
      const rp = enc.beginRenderPass({
        label: "blur-mip",
        colorAttachments: [
          {
            view: t.mipViews[k],
            loadOp: "clear",
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            storeOp: "store",
          },
        ],
      });
      rp.setPipeline(this.rt.blurPipe);
      rp.setBindGroup(0, t.mipGroups[k - 1]);
      rp.draw(3, 1);
      rp.end();
    }

    let readProbe = false;
    if (
      probeRectPx &&
      probeRectPx[2] > probeRectPx[0] &&
      probeRectPx[3] > probeRectPx[1] &&
      this.readState === 0
    ) {
      this.probeData[0] = probeRectPx[0];
      this.probeData[1] = probeRectPx[1];
      this.probeData[2] = probeRectPx[2];
      this.probeData[3] = probeRectPx[3];
      dev.queue.writeBuffer(this.probesBuf, 0, this.probeData);

      this.infoF32[0] = t.width;
      this.infoF32[1] = t.height;
      this.infoF32[2] = t.width;
      this.infoF32[3] = t.height;
      this.infoU32[4] = 0;
      this.infoU32[5] = 0;
      this.infoU32[6] = 0;
      this.infoU32[7] = 0;
      dev.queue.writeBuffer(this.infoBuf, 0, this.infoF32);

      const cp = enc.beginComputePass({ label: "stats" });
      cp.setPipeline(this.rt.statsPipe);
      cp.setBindGroup(0, t.statsGroup);
      cp.dispatchWorkgroups(1, 1, 1);
      cp.end();
      enc.copyBufferToBuffer(this.statsBuf, 0, this.readBuf, 0, 8);
      readProbe = true;
    }

    dev.queue.submit([enc.finish()]);
    if (readProbe) {
      this.readState = 1;
      void this.readBuf
        .mapAsync(BUF_MAP_READ, 0, 8)
        .then(() => {
          if (this.destroyed) {
            try {
              this.readBuf.unmap();
            } catch {
              // ignore
            }
            return;
          }
          this.readState = 2;
        })
        .catch(() => {
          this.readState = 3;
        });
    }
  }

  render(
    pixelWidth: number,
    pixelHeight: number,
    params: GlassRenderParams,
    shapes: readonly GlassShapeInput[]
  ): GlassRenderResult {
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
    options: GlassFrameOptions,
    clusters: readonly GlassClusterDrawInput[]
  ): GlassRenderResult {
    const initialDark = Boolean(options.initialDark);
    if (this.destroyed || clusters.length === 0) {
      return { moving: false, darkness: initialDark ? 1 : 0 };
    }

    if (this.readState === 2) {
      try {
        const vals = new Float32Array(this.readBuf.getMappedRange(0, 8));
        if (Number.isFinite(vals[0]) && Number.isFinite(vals[1])) {
          if (!this.adapt.known) {
            this.adapt.known = true;
            const targetDark = initialDark ? vals[0] <= 0.78 : vals[0] < 0.3;
            this.adapt.isDark = targetDark;
            this.adapt.dark.value = targetDark ? 1 : 0;
            this.adapt.dark.velocity = 0;
            this.adapt.dark.started = true;
          }
          this.adapt.mean = vals[0];
          this.adapt.dev = vals[1];
        }
      } finally {
        try {
          this.readBuf.unmap();
        } catch {
          // ignore
        }
        this.readState = 0;
      }
    } else if (this.readState === 3) {
      this.readState = 0;
    }

    const t = this.ensureTargets(pixelWidth, pixelHeight);
    if (!t?.hasBackdrop) {
      return { moving: false, darkness: this.lastDarkness };
    }

    const dt = clamp(options.dtSec ?? 1 / 60, 1 / 240, 0.05);
    const [darkness, shadowBoost, adaptMoving] = stepAdapt(
      this.adapt,
      options.adaptive !== false,
      initialDark,
      dt
    );
    this.lastDarkness = darkness;

    const ppp = Math.max(1, options.dpr);
    const blurScale = (options.blur ?? 0.35) / 0.35;
    const refK = Math.max(0, options.refractionLevel ?? 1);
    const spec = clamp((options.specularOpacity ?? 0.55) / 0.55, 0, 2.5);
    const satK = clamp((options.specularSaturation ?? 6) / 6, 0.35, 2);
    const wf = t.width;
    const hf = t.height;

    const gsh = this.gshapesData;
    const gf = this.glassesF32;
    const gu = this.glassesU32;
    let shapeCount = 0;
    let glassCount = 0;

    for (let ci = 0; ci < clusters.length && glassCount < MAX_GLASS; ci++) {
      const cl = clusters[ci];
      if (cl.shapes.length === 0 || shapeCount >= MAX_SHAPES) continue;
      let mat: GlassMaterialPreset =
        cl.preset ??
        (cl.material === "tinted" ? MATERIAL_REGULAR : MATERIAL_CLEAR);
      if (!cl.preset && cl.tintColor && cl.tintColor[3] > 0.001) {
        mat = tintedMaterial(mat, cl.tintColor);
      }
      const defaultTint: RgbaTuple = mat.tint ?? [0, 0, 0, 0];

      const start = shapeCount;
      let uMinX = Infinity;
      let uMinY = Infinity;
      let uMaxX = -Infinity;
      let uMaxY = -Infinity;

      for (let si = 0; si < cl.shapes.length && shapeCount < MAX_SHAPES; si++) {
        const sh = cl.shapes[si];
        const [rx, ry, power] = resolveCorner(sh.radius, sh.width, sh.height);
        const cx = sh.x + sh.width * 0.5;
        const cy = sh.y + sh.height * 0.5;
        const tint = sh.tint ?? defaultTint;
        const o = shapeCount * 12;
        gsh[o] = cx * ppp;
        gsh[o + 1] = cy * ppp;
        gsh[o + 2] = sh.width * 0.5 * ppp;
        gsh[o + 3] = sh.height * 0.5 * ppp;
        gsh[o + 4] = rx * ppp;
        gsh[o + 5] = ry * ppp;
        gsh[o + 6] = power;
        gsh[o + 7] = 0;
        gsh[o + 8] = tint[0];
        gsh[o + 9] = tint[1];
        gsh[o + 10] = tint[2];
        gsh[o + 11] = tint[3];
        shapeCount++;

        if (sh.x < uMinX) uMinX = sh.x;
        if (sh.y < uMinY) uMinY = sh.y;
        if (sh.x + sh.width > uMaxX) uMaxX = sh.x + sh.width;
        if (sh.y + sh.height > uMaxY) uMaxY = sh.y + sh.height;
      }

      const count = shapeCount - start;
      const uw = uMaxX - uMinX;
      const uh = uMaxY - uMinY;
      if (count === 0 || uw <= 0 || uh <= 0) continue;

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
      const g = glassCount * 52;

      gf[g] = clamp((uMinX - padPt) * ppp, 0, wf);
      gf[g + 1] = clamp((uMinY - padPt) * ppp, 0, hf);
      gf[g + 2] = clamp((uMaxX + padPt) * ppp, 0, wf);
      gf[g + 3] = clamp((uMaxY + padPt) * ppp, 0, hf);
      gf[g + 4] = 0;
      gf[g + 5] = 0;
      gf[g + 6] = wf;
      gf[g + 7] = hf;
      gf[g + 8] = mat.sideways;
      gf[g + 9] = mat.cornerDispersion;
      gf[g + 10] = darkness;
      gf[g + 11] = mat.tintFollow;
      gu[g + 12] = start;
      gu[g + 13] = count;
      gu[g + 14] = 0;
      gf[g + 15] = fuse * ppp;

      gf[g + 16] = mat.refraction * refK * ppp;
      gf[g + 17] = mat.depth * ppp;
      gf[g + 18] = mat.outerRefraction * refK * ppp;
      gf[g + 19] = mat.outerDepth * ppp;

      gf[g + 20] = mat.dispersion * Math.min(satK, 1.5);
      gf[g + 21] = Math.max(0, mat.blur * blurScale * ppp);
      gf[g + 22] = mat.magnify + 0.04 * pressAmount;
      gf[g + 23] = opacity;

      gf[g + 24] = lerp(mat.lightRange[0], mat.darkRange[0], darkness);
      gf[g + 25] = lerp(mat.lightRange[1], mat.darkRange[1], darkness);
      gf[g + 26] = 1 + (mat.saturation - 1) * satK;
      gf[g + 27] = pressBend;

      gf[g + 28] = mat.rim * spec * lerp(1, 0.72, darkness);
      gf[g + 29] = Math.max(0.8, mat.rimWidth * ppp);
      gf[g + 30] = mat.darkEdge * lerp(1, 0.5, darkness);
      gf[g + 31] = mat.lightSpill;

      gf[g + 32] = mat.innerGlow * spec;
      gf[g + 33] = mat.innerShadow;
      gf[g + 34] = 0.06 * pressAmount * (1 - 0.35 * darkness);
      gf[g + 35] = mat.rimBase * lerp(1, 0.7, darkness);

      gf[g + 36] = mat.pinch * refK * ppp;
      gf[g + 37] = mat.pinchWidth * ppp;
      gf[g + 38] = ox * ppp;
      gf[g + 39] = oy * ppp;

      gf[g + 40] =
        (mat.shadow + shadowBoost * 0.14) *
        (1 + 0.35 * darkness) *
        (1 - 0.15 * pressAmount);
      gf[g + 41] = mat.shadowRadius * ppp;
      gf[g + 42] = mat.shadowY * ppp;
      gf[g + 43] = mat.shadowTint;

      gf[g + 44] = cl.glow ? cl.glow[0] * ppp : 0;
      gf[g + 45] = cl.glow ? cl.glow[1] * ppp : 0;
      gf[g + 46] = cl.glow ? cl.glow[2] : 0;
      gf[g + 47] = Math.max(28 * ppp, minDim * 0.85 * ppp);

      gf[g + 48] = 0;
      gf[g + 49] = 0;
      gf[g + 50] = 0;
      gf[g + 51] = 0;
      glassCount++;
    }

    if (glassCount === 0) {
      return { moving: adaptMoving, darkness };
    }

    const gd = this.globalsData;
    const cd = options.cursorDir;
    let cx = DEFAULT_LIGHT_DIR[0];
    let cy = DEFAULT_LIGHT_DIR[1];
    if (cd && Number.isFinite(cd[0]) && Number.isFinite(cd[1])) {
      const cl = Math.hypot(cd[0], cd[1]);
      if (cl > 1e-4) {
        cx = cd[0] / cl;
        cy = cd[1] / cl;
      }
    }
    gd[0] = wf;
    gd[1] = hf;
    gd[2] = wf;
    gd[3] = hf;
    gd[4] = DEFAULT_LIGHT_DIR[0];
    gd[5] = DEFAULT_LIGHT_DIR[1];
    gd[6] = options.timeSec ?? 0;
    gd[7] = ppp;
    gd[8] = 0;
    gd[9] = clamp(options.cursorMix ?? 0, 0, 1);
    gd[10] = cx;
    gd[11] = cy;

    const dev = this.rt.device;
    dev.queue.writeBuffer(this.globalsBuf, 0, gd);
    dev.queue.writeBuffer(this.glassesBuf, 0, gf.subarray(0, glassCount * 52));
    dev.queue.writeBuffer(this.gshapesBuf, 0, gsh.subarray(0, shapeCount * 12));

    let frameView: WgpuTextureView;
    try {
      frameView = this.ctx.getCurrentTexture().createView();
    } catch {
      this.ctx.configure({
        device: dev,
        format: this.format,
        alphaMode: "premultiplied",
      });
      return { moving: true, darkness };
    }

    const enc = dev.createCommandEncoder({ label: "glass-render" });
    const rp1 = enc.beginRenderPass({
      label: "glass-pass",
      colorAttachments: [
        {
          view: t.sceneView,
          loadOp: "clear",
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          storeOp: "store",
        },
      ],
    });
    rp1.setPipeline(this.rt.glassPipe);
    rp1.setBindGroup(0, this.baseGroup);
    rp1.setBindGroup(1, t.backdropGroup);
    rp1.draw(4, glassCount);
    rp1.end();

    const rp2 = enc.beginRenderPass({
      label: "present-pass",
      colorAttachments: [
        {
          view: frameView,
          loadOp: "clear",
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          storeOp: "store",
        },
      ],
    });
    rp2.setPipeline(this.rt.getPresentPipe(this.format));
    rp2.setBindGroup(0, t.presentGroup);
    rp2.draw(3, 1);
    rp2.end();

    dev.queue.submit([enc.finish()]);
    return { moving: adaptMoving || this.readState !== 0, darkness };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.targets?.backdrop.destroy();
    this.targets?.scene.destroy();
    this.targets = null;
    this.globalsBuf.destroy();
    this.masksBuf.destroy();
    this.glassesBuf.destroy();
    this.gshapesBuf.destroy();
    this.probesBuf.destroy();
    this.statsBuf.destroy();
    this.infoBuf.destroy();
    this.readBuf.destroy();
    try {
      this.ctx.unconfigure?.();
    } catch {
      // ignore
    }
  }
}

let runtimePromise: Promise<AnyGlassRuntime | null> | null = null;
let cachedRuntime: AnyGlassRuntime | null | undefined;

export async function ensureGlassRuntime(): Promise<AnyGlassRuntime | null> {
  if (cachedRuntime !== undefined) return cachedRuntime;
  if (!isGlassGpuSupported()) {
    cachedRuntime = null;
    return null;
  }
  if (!runtimePromise) {
    runtimePromise = (async () => {
      if (isWebGpuSupported()) {
        try {
          const gpu = (navigator as unknown as WgpuNavigator).gpu;
          const adapter = await gpu?.requestAdapter?.();
          if (adapter) {
            const device = await adapter.requestDevice({
              label: "liquid-glass-webgpu",
            });
            if (device) {
              const format = gpu?.getPreferredCanvasFormat?.() ?? "bgra8unorm";
              const rt = new GlassRuntime(device, format);
              void device.lost?.then(() => {
                if (cachedRuntime === rt) {
                  cachedRuntime = undefined;
                  runtimePromise = null;
                }
              });
              cachedRuntime = rt;
              return rt;
            }
          }
        } catch {
          // Fall through to WebGL2
        }
      }
      if (isWebGl2Supported()) {
        try {
          const rt = new WebGl2GlassRuntime();
          cachedRuntime = rt;
          return rt;
        } catch {
          // Fall through to SVG/CSS
        }
      }
      cachedRuntime = null;
      return null;
    })();
  }
  return runtimePromise;
}
