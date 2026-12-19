import type { Registry } from "shadcn/schema";

export const lib: Registry["items"] = [
  {
    name: "liquid-glass-lib",
    type: "registry:lib",
    title: "Liquid Glass Utilities",
    description:
      "Shared refraction and displacement utilities for iOS 26-inspired liquid glass effects.",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["motion"],
    files: [
      {
        path: "liquid-glass-lib/refraction-filter.tsx",
        type: "registry:component",
      },
      {
        path: "liquid-glass-lib/cluster-context.ts",
        type: "registry:lib",
      },
      {
        path: "liquid-glass-lib/cluster-sdf.ts",
        type: "registry:lib",
      },
      {
        path: "liquid-glass-lib/cluster-map.ts",
        type: "registry:lib",
      },
      {
        path: "src/lib/displacementMap.ts",
        type: "registry:lib",
      },
      {
        path: "src/lib/specular.ts",
        type: "registry:lib",
      },
      {
        path: "src/lib/surfaceEquations.ts",
        type: "registry:lib",
      },
    ],
  },
  {
    name: "liquid-glass-webgpu",
    type: "registry:lib",
    title: "Liquid Glass GPU Runtime",
    description:
      "Pure TypeScript WebGPU + WebGL2 shader runtime, spring physics, reusable GPU lens, and DOM backdrop snapshot helper ported from rust-glass.",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    files: [
      {
        path: "liquid-glass-webgpu/webgpu-shaders.ts",
        type: "registry:lib",
      },
      {
        path: "liquid-glass-webgpu/webgpu-physics.ts",
        type: "registry:lib",
      },
      {
        path: "liquid-glass-webgpu/webgpu-dom-snapshot.ts",
        type: "registry:lib",
      },
      {
        path: "liquid-glass-webgpu/webgl2-engine.ts",
        type: "registry:lib",
      },
      {
        path: "liquid-glass-webgpu/webgpu-engine.ts",
        type: "registry:lib",
      },
      {
        path: "liquid-glass-webgpu/webgpu-lens.tsx",
        type: "registry:component",
      },
    ],
  },
];
