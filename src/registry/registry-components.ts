import type { Registry } from "shadcn/schema";

import { registryItemUrl } from "../config/registry";

export const components: Registry["items"] = [
  {
    name: "theme-switcher",
    type: "registry:component",
    description:
      "A theme switcher component for Next.js apps with next-themes and Tailwind CSS, supporting system, light, and dark modes.",
    title: "Theme Switcher",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "next-themes", "lucide-react", "motion"],
    registryDependencies: [
      registryItemUrl("use-sound"),
      registryItemUrl("use-theme-transition"),
    ],
    files: [
      {
        path: "theme-switcher/theme-switcher.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/theme-switcher-component",
  },
  {
    name: "apple-hello-effect",
    type: "registry:component",
    description:
      "Create a multilingual Hello writing effect inspired by Apple using Motion for React.",
    title: "Apple Hello Effect",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "motion"],
    files: [
      {
        path: "apple-hello-effect/apple-hello-effect.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/apple-hello-effect",
  },

  {
    name: "work-experience",
    type: "registry:component",
    description:
      "Displays a list of work experiences with role details and durations.",
    title: "Work Experience",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "react-markdown", "lucide-react"],
    devDependencies: ["@tailwindcss/typography", "tw-animate-css"],
    registryDependencies: ["collapsible", "separator"],
    files: [
      {
        path: "work-experience/work-experience.tsx",
        type: "registry:component",
      },
    ],
    cssVars: {
      light: {
        background: "oklch(1 0 0)",
        muted: "oklch(0.967 0.001 286.375)",
        "muted-foreground": "oklch(0.552 0.016 285.938)",
        border: "oklch(0.92 0.004 286.32)",
      },
      dark: {
        background: "oklch(0.141 0.005 285.823)",
        muted: "oklch(0.274 0.006 286.033)",
        "muted-foreground": "oklch(0.705 0.015 286.067)",
        border: "oklch(0.274 0.006 286.033)",
      },
    },
    css: {
      '@import "tw-animate-css"': {},
      "@plugin @tailwindcss/typography": {},
    },
    docs: "https://jyotimoydas.in/components/work-experience-component",
  },
  {
    name: "shimmering-text",
    type: "registry:component",
    description: "Smooth shimmering text animation built with Motion.",
    title: "Shimmering Text",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "motion"],
    files: [
      {
        path: "shimmering-text/shimmering-text.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/shimmering-text",
  },
  {
    name: "slide-to-unlock",
    type: "registry:component",
    description:
      "A WebGPU/WebGL2 liquid glass slide-to-confirm track whose glass thumb refracts the track and fill as you slide.",
    title: "Slide to Unlock",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    registryDependencies: [registryItemUrl("liquid-glass-webgpu")],
    files: [
      {
        path: "slide-to-unlock/slide-to-unlock.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/slide-to-unlock",
  },
  {
    name: "liquid-glass-switch",
    type: "registry:component",
    description:
      "An iOS 26-inspired liquid glass switch with WebGPU/WebGL2 optical refraction and smooth cursor rim lighting.",
    title: "Liquid Glass Switch",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "sonner"],
    registryDependencies: [
      registryItemUrl("use-sound"),
      registryItemUrl("liquid-glass-webgpu"),
    ],
    files: [
      {
        path: "liquid-glass-switch/liquid-glass-switch.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-switch",
  },
  {
    name: "liquid-glass-slider",
    type: "registry:component",
    description:
      "An iOS 26-inspired liquid glass slider with draggable thumb, size variants, and WebGPU/WebGL2 optical refraction.",
    title: "Liquid Glass Slider",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn"],
    registryDependencies: [registryItemUrl("liquid-glass-webgpu")],
    files: [
      {
        path: "liquid-glass-slider/liquid-glass-slider.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-slider",
  },
  {
    name: "liquid-glass-searchbox",
    type: "registry:component",
    description:
      "An iOS 26-inspired liquid glass searchbox with focus animations and WebGPU/WebGL2 optical refraction.",
    title: "Liquid Glass Searchbox",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "motion", "lucide-react"],
    registryDependencies: [registryItemUrl("liquid-glass-webgpu")],
    files: [
      {
        path: "liquid-glass-searchbox/liquid-glass-searchbox.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-searchbox",
  },
  {
    name: "liquid-glass-button",
    type: "registry:component",
    description:
      "A bouncy liquid glass button with WebGPU/WebGL2 shader refraction, rubber-band gel pull physics, proximity melting, and automatic CSS fallback.",
    title: "Liquid Glass Button",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "motion", "lucide-react"],
    registryDependencies: [
      registryItemUrl("liquid-glass-lib"),
      registryItemUrl("liquid-glass-webgpu"),
      registryItemUrl("liquid-glass-group"),
    ],
    files: [
      {
        path: "liquid-glass-button/liquid-glass-button.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-button",
  },
  {
    name: "liquid-glass-group",
    type: "registry:component",
    description:
      "Decoupled SDF liquid melt and unified WebGPU/SVG bezel refraction container for neighbouring Liquid Glass buttons.",
    title: "Liquid Glass Group",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn"],
    registryDependencies: [
      registryItemUrl("liquid-glass-lib"),
      registryItemUrl("liquid-glass-webgpu"),
    ],
    files: [
      {
        path: "liquid-glass-group/liquid-glass-group.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-button",
  },
  {
    name: "liquid-glass-dialog",
    type: "registry:component",
    description:
      "An Apple-inspired liquid glass dialog and alert dialog built on Base UI with WebGPU/WebGL2 optical refraction.",
    title: "Liquid Glass Dialog",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "@base-ui/react", "motion", "lucide-react"],
    registryDependencies: [
      registryItemUrl("liquid-glass-webgpu"),
      registryItemUrl("liquid-glass-button"),
    ],
    files: [
      {
        path: "liquid-glass-dialog/liquid-glass-dialog.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-dialog",
  },
  {
    name: "liquid-glass-menu",
    type: "registry:component",
    description:
      "A WebGPU/WebGL2 liquid glass menu whose capsule button morphs smoothly into the menu with press-slide-release selection and optical refraction.",
    title: "Liquid Glass Menu",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "lucide-react"],
    registryDependencies: [registryItemUrl("liquid-glass-webgpu")],
    files: [
      {
        path: "liquid-glass-menu/liquid-glass-menu.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-menu",
  },
  {
    name: "liquid-glass-combobox",
    type: "registry:component",
    description:
      "A WebGPU/WebGL2 liquid glass combo box built on Liquid Glass Menu with morphing popup physics, checkmarks, and keyboard navigation.",
    title: "Liquid Glass Combobox",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    registryDependencies: [registryItemUrl("liquid-glass-menu")],
    files: [
      {
        path: "liquid-glass-combobox/liquid-glass-combobox.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-combobox",
  },
  {
    name: "liquid-glass-checkbox",
    type: "registry:component",
    description:
      "A WebGPU/WebGL2 liquid glass checkbox with press swell, bouncy accent fill, and stroke-by-stroke animated checkmark.",
    title: "Liquid Glass Checkbox",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn"],
    registryDependencies: [registryItemUrl("liquid-glass-webgpu")],
    files: [
      {
        path: "liquid-glass-checkbox/liquid-glass-checkbox.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-checkbox",
  },
  {
    name: "liquid-glass-radio",
    type: "registry:component",
    description:
      "A WebGPU/WebGL2 liquid glass radio button and radio group with press swell, bouncy dot overshoot, and arrow-key navigation.",
    title: "Liquid Glass Radio",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn"],
    registryDependencies: [registryItemUrl("liquid-glass-webgpu")],
    files: [
      {
        path: "liquid-glass-radio/liquid-glass-radio.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/liquid-glass-radio",
  },
  {
    name: "command-box",
    type: "registry:component",
    description:
      "A customizable command palette/search box with keyboard shortcuts and footer logo customization.",
    title: "Command Box",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "cmdk", "lucide-react", "react-hotkeys-hook"],
    registryDependencies: ["button", "command", "kbd", "separator"],
    files: [
      {
        path: "command-box/command-box.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/command-box",
  },

  {
    name: "github-stars",
    type: "registry:component",
    description:
      "Display GitHub repository star count with formatted numbers and a tooltip showing the full count.",
    title: "GitHub Stars",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    registryDependencies: ["button", "tooltip"],
    files: [
      {
        path: "github-stars/github-stars.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/github-stars",
  },
  {
    name: "collapsing-toc",
    type: "registry:component",
    description:
      "A minimal table of contents that collapses into a line of dashes while you scroll and reveals nested headings with a progressive blur on hover.",
    title: "Collapsing TOC",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn"],
    files: [
      {
        path: "collapsing-toc/collapsing-toc.tsx",
        type: "registry:component",
      },
    ],
    css: {
      ".collapsing-toc": {
        "--toc-ease-reveal": "cubic-bezier(0.16, 1, 0.3, 1)",
        "--toc-reveal-blur": "4px",
        "--toc-reveal-shift": "-4px",
        "--toc-reveal-step": "35ms",
        "--toc-reveal-row": "height 0.3s var(--toc-ease-reveal)",
        "--toc-reveal-enter":
          "opacity 0.4s ease, filter 0.55s var(--toc-ease-reveal), translate 0.55s var(--toc-ease-reveal)",
        "--toc-reveal-exit":
          "opacity 0.15s ease, filter 0.3s var(--toc-ease-reveal), translate 0.3s var(--toc-ease-reveal)",
      },
      '.collapsing-toc[data-side="right"]': {
        "--toc-reveal-shift": "4px",
      },
      ".collapsing-toc-backdrop": {
        position: "absolute",
        inset: "-10px -14px",
        "z-index": "0",
        "pointer-events": "none",
        "background-color":
          "color-mix(in srgb, var(--background) 68%, transparent)",
        "-webkit-backdrop-filter": "blur(14px) saturate(1.2)",
        "backdrop-filter": "blur(14px) saturate(1.2)",
        "mask-image":
          "linear-gradient(to right, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%), linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%)",
        "mask-composite": "intersect",
        "-webkit-mask-image":
          "linear-gradient(to right, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%), linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%)",
        "-webkit-mask-composite": "source-in",
        opacity: "0",
        transition: "opacity 0.25s var(--toc-ease-reveal)",
      },
      ".collapsing-toc:hover .collapsing-toc-backdrop, .collapsing-toc:has(:focus-visible) .collapsing-toc-backdrop":
        {
          opacity: "1",
        },
      ".collapsing-toc-scroll": {
        position: "relative",
        "z-index": "1",
        "overflow-y": "auto",
        "overscroll-behavior": "contain",
        "scrollbar-width": "none",
        "-ms-overflow-style": "none",
      },
      ".collapsing-toc-scroll::-webkit-scrollbar": {
        display: "none",
      },
      ".collapsing-toc-list": {
        display: "flex",
        "flex-direction": "column",
        gap: "0",
        transition: "gap 0.45s var(--toc-ease-reveal)",
      },
      ".collapsing-toc:hover .collapsing-toc-list, .collapsing-toc:has(:focus-visible) .collapsing-toc-list":
        {
          gap: "4px",
        },
      ".collapsing-toc-row": {
        height: "10px",
        overflow: "hidden",
        transition: "var(--toc-reveal-row), background-color 0.2s ease-out",
      },
      ".collapsing-toc:hover .collapsing-toc-row, .collapsing-toc:has(:focus-visible) .collapsing-toc-row":
        {
          height: "24px",
          "transition-delay":
            "calc(min(var(--toc-i, 0), 10) * var(--toc-reveal-step)), 0s",
        },
      ".collapsing-toc-dash-wrap": {
        "transform-origin": "0 50%",
        transition: "opacity 0.25s ease, scale 0.3s var(--toc-ease-reveal)",
      },
      '.collapsing-toc[data-side="right"] .collapsing-toc-dash-wrap': {
        "transform-origin": "100% 50%",
      },
      ".collapsing-toc:hover .collapsing-toc-dash-wrap, .collapsing-toc:has(:focus-visible) .collapsing-toc-dash-wrap":
        {
          opacity: "0",
          scale: "0.15 1",
        },
      ".collapsing-toc-hairline": {
        height: "1.5px",
      },
      ".collapsing-toc-label": {
        opacity: "0",
        filter: "blur(var(--toc-reveal-blur))",
        translate: "var(--toc-reveal-shift) -50%",
        "will-change": "opacity, filter, translate",
        transition: "var(--toc-reveal-exit), color 0.2s ease-out",
      },
      ".collapsing-toc:hover .collapsing-toc-label, .collapsing-toc:has(:focus-visible) .collapsing-toc-label":
        {
          opacity: "1",
          filter: "blur(0px)",
          translate: "0 -50%",
          transition: "var(--toc-reveal-enter), color 0.2s ease-out",
          "transition-delay":
            "calc(min(var(--toc-i, 0), 10) * var(--toc-reveal-step)), calc(min(var(--toc-i, 0), 10) * var(--toc-reveal-step)), calc(min(var(--toc-i, 0), 10) * var(--toc-reveal-step)), 0s",
        },
    },
    docs: "https://jyotimoydas.in/components/collapsing-toc",
  },
  {
    name: "dynamic-scroll-island-toc",
    type: "registry:component",
    description:
      "An iOS Dynamic Island-style scroll progress indicator with expandable TOC navigation.",
    title: "Dynamic Scroll Island TOC",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "motion", "lucide-react"],
    files: [
      {
        path: "dynamic-scroll-island-toc/dynamic-scroll-island-toc.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/dynamic-scroll-island-toc",
  },
  {
    name: "status-button",
    type: "registry:component",
    description:
      "A stateful button with animated transitions between normal, loading, success, and error states.",
    title: "Status Button",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "motion", "react-icons", "class-variance-authority"],
    files: [
      {
        path: "status-button/status-button.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/status-button",
  },
  {
    name: "status-indicator",
    type: "registry:component",
    description:
      "A toast notification that displays animated status transitions using Sonner.",
    title: "Status Indicator",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["sonner"],
    registryDependencies: [registryItemUrl("status-button")],
    files: [
      {
        path: "status-indicator/status-indicator.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/status-indicator",
  },
  {
    name: "text-bounds",
    type: "registry:component",
    description:
      "A Figma-style inline text selection frame with corner handles, rolling pixel dimensions, and velocity-driven pendulum hover cards.",
    title: "Text Bounds",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn", "motion"],
    files: [
      {
        path: "text-bounds/text-bounds.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/text-bounds",
  },
  {
    name: "kinetic-keyword",
    type: "registry:component",
    description:
      "Monochrome bold inline keywords paired with 18px duotone SVG icons that color and animate with pure CSS keyframes on hover.",
    title: "Kinetic Keyword",
    author: "jyotirmoydas <jyotirmoydas12345@gmail.com>",
    dependencies: ["cn"],
    files: [
      {
        path: "kinetic-keyword/kinetic-keyword.tsx",
        type: "registry:component",
      },
    ],
    docs: "https://jyotimoydas.in/components/kinetic-keyword",
  },
];
