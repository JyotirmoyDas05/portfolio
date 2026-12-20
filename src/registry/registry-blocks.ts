import type { Registry } from "shadcn/schema";

import { registryItemUrl } from "../config/registry";

function block(
  name: string,
  title: string,
  description: string,
  demo: string,
  registryDependencies: string[],
  docs?: string
): Registry["items"][number] {
  return {
    name,
    type: "registry:block",
    title,
    description,
    registryDependencies,
    docs,
    files: [{ path: `examples/${demo}.tsx`, type: "registry:component" }],
  };
}

export const blocks: Registry["items"] = [
  block(
    "work-experience-block-01",
    "Work Experience Block",
    "A work experience list with expandable roles, using sample data.",
    "work-experience-demo",
    [registryItemUrl("work-experience")],
    "This demo loads images from assets.jyotimoydas.in. Add it to images.remotePatterns in next.config.ts, or replace the image URLs."
  ),
  block(
    "shimmering-text-block-01",
    "Shimmering Text Block 01",
    "Shimmering text at a larger size.",
    "shimmering-text-demo-01",
    [registryItemUrl("shimmering-text")]
  ),
  block(
    "shimmering-text-block-02",
    "Shimmering Text Block 02",
    "Shimmering text with custom colors for a loading message.",
    "shimmering-text-demo-02",
    [registryItemUrl("shimmering-text")]
  ),
  block(
    "slide-to-unlock-block-01",
    "Slide to Unlock Block 01",
    "A bare WebGPU/WebGL2 liquid glass slide-to-unlock track with interactive lock animation and rim mirroring.",
    "slide-to-unlock-demo-01",
    [registryItemUrl("slide-to-unlock")]
  ),
  block(
    "slide-to-unlock-block-02",
    "Slide to Unlock Block 02",
    "A slide-to-unlock track with async pending and success states.",
    "slide-to-unlock-demo-02",
    [registryItemUrl("slide-to-unlock")]
  ),
  block(
    "slide-to-unlock-block-03",
    "Slide to Unlock Block 03",
    "A slide-to-confirm track with custom fill colors and large size.",
    "slide-to-unlock-demo-03",
    [registryItemUrl("slide-to-unlock")]
  ),
  block(
    "slide-to-unlock-block-04",
    "Slide to Unlock Block 04",
    "A disabled slide-to-unlock track.",
    "slide-to-unlock-demo-04",
    [registryItemUrl("slide-to-unlock")]
  ),
  block(
    "liquid-glass-switch-block-01",
    "Liquid Glass Switch Block 01",
    "The default liquid glass switch.",
    "liquid-glass-switch-demo-01",
    [registryItemUrl("liquid-glass-switch")]
  ),
  block(
    "liquid-glass-switch-block-02",
    "Liquid Glass Switch Block 02",
    "A liquid glass switch with custom thumb, track and toast colors.",
    "liquid-glass-switch-demo-02",
    [registryItemUrl("liquid-glass-switch")]
  ),
  block(
    "liquid-glass-switch-block-03",
    "Liquid Glass Switch Block 03",
    "A liquid glass switch with tuned glass refraction settings.",
    "liquid-glass-switch-demo-03",
    [registryItemUrl("liquid-glass-switch")]
  ),
  block(
    "liquid-glass-switch-block-04",
    "Liquid Glass Switch Block 04",
    "A disabled liquid glass switch.",
    "liquid-glass-switch-demo-04",
    [registryItemUrl("liquid-glass-switch")]
  ),
  block(
    "liquid-glass-slider-block-01",
    "Liquid Glass Slider Block 01",
    "A liquid glass slider with a default value and a change handler.",
    "liquid-glass-slider-demo-01",
    [registryItemUrl("liquid-glass-slider")]
  ),
  block(
    "liquid-glass-slider-block-02",
    "Liquid Glass Slider Block 02",
    "A liquid glass slider with custom fill, track and thumb colors.",
    "liquid-glass-slider-demo-02",
    [registryItemUrl("liquid-glass-slider")]
  ),
  block(
    "liquid-glass-slider-block-03",
    "Liquid Glass Slider Block 03",
    "A liquid glass slider with tuned glass refraction settings.",
    "liquid-glass-slider-demo-03",
    [registryItemUrl("liquid-glass-slider")]
  ),
  block(
    "liquid-glass-searchbox-block-01",
    "Liquid Glass Searchbox Block 01",
    "A liquid glass searchbox with a controlled value and a clear button.",
    "liquid-glass-searchbox-demo-01",
    [registryItemUrl("liquid-glass-searchbox")]
  ),
  block(
    "liquid-glass-searchbox-block-02",
    "Liquid Glass Searchbox Block 02",
    "A liquid glass searchbox with custom dimensions, placeholder, and optical refraction settings.",
    "liquid-glass-searchbox-demo-02",
    [registryItemUrl("liquid-glass-searchbox")]
  ),
  block(
    "liquid-glass-button-block-01",
    "Liquid Glass Button Block 01",
    "A clear liquid glass button with live WebGPU/WebGL2 refraction over a subtle grid.",
    "liquid-glass-button-demo-01",
    [registryItemUrl("liquid-glass-button")]
  ),
  block(
    "liquid-glass-button-block-02",
    "Liquid Glass Button Block 02",
    "Clear and tinted liquid glass buttons across sizes and colors.",
    "liquid-glass-button-demo-02",
    [registryItemUrl("liquid-glass-button")]
  ),
  block(
    "liquid-glass-button-block-03",
    "Liquid Glass Button Block 03",
    "Interactive hold-and-drag gel pull physics and proximity melting on liquid glass buttons.",
    "liquid-glass-button-demo-03",
    [
      registryItemUrl("liquid-glass-button"),
      registryItemUrl("liquid-glass-group"),
    ]
  ),
  block(
    "liquid-glass-button-block-04",
    "Liquid Glass Button Block 04",
    "Props showcase comparing material, tint, size, icon, and pull options.",
    "liquid-glass-button-demo-04",
    [registryItemUrl("liquid-glass-button")]
  ),
  block(
    "liquid-glass-button-block-05",
    "Liquid Glass Button Block 05",
    "Interactive proximity melt demo showing decoupled SDF shape merging and concave neck refraction.",
    "liquid-glass-button-demo-05",
    [
      registryItemUrl("liquid-glass-button"),
      registryItemUrl("liquid-glass-group"),
      registryItemUrl("liquid-glass-slider"),
    ]
  ),
  block(
    "liquid-glass-button-block-06",
    "Liquid Glass Button Block 06",
    "Liquid glass split button that parts into colorful translucent drops and fuses smoothly back together.",
    "liquid-glass-button-demo-06",
    [
      registryItemUrl("liquid-glass-button"),
      registryItemUrl("liquid-glass-group"),
    ]
  ),
  block(
    "liquid-glass-dialog-block-01",
    "Liquid Glass Dialog Block 01",
    "A liquid glass rename dialog with form submission and WebGPU/WebGL2 optical refraction.",
    "liquid-glass-dialog-demo-01",
    [registryItemUrl("liquid-glass-dialog")]
  ),
  block(
    "liquid-glass-dialog-block-02",
    "Liquid Glass Dialog Block 02",
    "An alert confirmation dialog with an icon and suppression checkbox.",
    "liquid-glass-dialog-demo-02",
    [registryItemUrl("liquid-glass-dialog")]
  ),
  block(
    "liquid-glass-dialog-block-03",
    "Liquid Glass Dialog Block 03",
    "A stacked three-action alert dialog controlled imperatively.",
    "liquid-glass-dialog-demo-03",
    [registryItemUrl("liquid-glass-dialog")]
  ),
  block(
    "liquid-glass-dialog-block-04",
    "Liquid Glass Dialog Block 04",
    "An inline liquid glass dialog over colorful tiles inside a frame.",
    "liquid-glass-dialog-demo-04",
    [registryItemUrl("liquid-glass-dialog")]
  ),
  block(
    "liquid-glass-menu-block-01",
    "Liquid Glass Menu Block 01",
    "An options liquid glass menu with press-slide-release selection and WebGPU/WebGL2 morphing.",
    "liquid-glass-menu-demo-01",
    [registryItemUrl("liquid-glass-menu")]
  ),
  block(
    "liquid-glass-menu-block-02",
    "Liquid Glass Menu Block 02",
    "An icon-triggered liquid glass menu with shortcuts, checkmarks, separator, and destructive action.",
    "liquid-glass-menu-demo-02",
    [registryItemUrl("liquid-glass-menu")]
  ),
  block(
    "liquid-glass-combobox-block-01",
    "Liquid Glass Combobox Block 01",
    "A size selector liquid glass combo box with morphing popup and checkmark.",
    "liquid-glass-combobox-demo-01",
    [registryItemUrl("liquid-glass-combobox")]
  ),
  block(
    "liquid-glass-combobox-block-02",
    "Liquid Glass Combobox Block 02",
    "A liquid glass combo box with leading icons for each option.",
    "liquid-glass-combobox-demo-02",
    [registryItemUrl("liquid-glass-combobox")]
  ),
  block(
    "liquid-glass-checkbox-block-01",
    "Liquid Glass Checkbox Block 01",
    "Interactive liquid glass checkboxes with stroke-by-stroke checkmarks and press swell.",
    "liquid-glass-checkbox-demo-01",
    [registryItemUrl("liquid-glass-checkbox")]
  ),
  block(
    "liquid-glass-checkbox-block-02",
    "Liquid Glass Checkbox Block 02",
    "Liquid glass checkboxes with custom accent colors and a disabled state.",
    "liquid-glass-checkbox-demo-02",
    [registryItemUrl("liquid-glass-checkbox")]
  ),
  block(
    "liquid-glass-radio-block-01",
    "Liquid Glass Radio Block 01",
    "A vertical liquid glass radio group with bouncy dot spring physics.",
    "liquid-glass-radio-demo-01",
    [registryItemUrl("liquid-glass-radio")]
  ),
  block(
    "liquid-glass-radio-block-02",
    "Liquid Glass Radio Block 02",
    "A horizontal liquid glass radio group with a custom accent color.",
    "liquid-glass-radio-demo-02",
    [registryItemUrl("liquid-glass-radio")]
  ),
  block(
    "scroll-fade-effect-block-01",
    "Scroll Fade Effect Block 01",
    "A vertical scroll fade over a long list of tags.",
    "scroll-fade-effect-demo-01",
    [registryItemUrl("scroll-fade-effect"), "separator"]
  ),
  block(
    "scroll-fade-effect-block-02",
    "Scroll Fade Effect Block 02",
    "A horizontal scroll fade over a row of artwork.",
    "scroll-fade-effect-demo-02",
    [registryItemUrl("scroll-fade-effect")],
    "This demo loads images from images.unsplash.com. Add it to images.remotePatterns in next.config.ts, or replace the image URLs."
  ),
  block(
    "scroll-fade-effect-block-03",
    "Scroll Fade Effect Block 03",
    "A vertical scroll fade applied to the shadcn scroll area.",
    "scroll-fade-effect-demo-03",
    [registryItemUrl("scroll-fade-effect"), "scroll-area", "separator"]
  ),
  block(
    "scroll-fade-effect-block-04",
    "Scroll Fade Effect Block 04",
    "A horizontal scroll fade applied to the shadcn scroll area.",
    "scroll-fade-effect-demo-04",
    [registryItemUrl("scroll-fade-effect"), "scroll-area"],
    "This demo loads images from images.unsplash.com. Add it to images.remotePatterns in next.config.ts, or replace the image URLs."
  ),
];
