import type { Metadata } from "next";

import {
  ComponentsBuiltForBar,
  ComponentsSeparator,
  RegistryCommandBar,
} from "@/components/components-registry-bar";
import { ComponentsViewToggle } from "@/components/components-view-toggle";
import { getPostsByCategory } from "@/features/blog/data/posts";
import CollapsingTocDemo1 from "@/registry/examples/collapsing-toc-demo-01";
import GitHubStarsDemo from "@/registry/examples/github-stars-demo";
import KineticKeywordDemo01 from "@/registry/examples/kinetic-keyword-demo-01";
import LiquidGlassSwitchDemo1 from "@/registry/examples/liquid-glass-switch-demo-01";
import ShimmeringTextDemo2 from "@/registry/examples/shimmering-text-demo-02";
import SlideToUnlockDemo1 from "@/registry/examples/slide-to-unlock-demo-01";
import StatusIndicatorDemo01 from "@/registry/examples/status-indicator-demo-01";
import TextBoundsDemo01 from "@/registry/examples/text-bounds-demo-01";
import WorkExperienceDemo from "@/registry/examples/work-experience-demo";

import { GridItem } from "./grid-item";
import {
  AppleHelloShowcaseDemo,
  CommandBoxShowcaseDemo,
  DynamicScrollIslandShowcaseDemo,
  LiquidGlassButtonShowcaseDemo,
  LiquidGlassCheckboxShowcaseDemo,
  LiquidGlassComboboxShowcaseDemo,
  LiquidGlassDialogShowcaseDemo,
  LiquidGlassMenuShowcaseDemo,
  LiquidGlassRadioShowcaseDemo,
  LiquidGlassSearchboxShowcaseDemo,
  LiquidGlassSliderShowcaseDemo,
  RemountOnThemeChange,
  StatusButtonShowcaseDemo,
  ThemeSwitcherShowcaseDemo,
} from "./showcase-demos";

export const metadata: Metadata = {
  title: "Components",
  description: "A collection of reusable components.",
  alternates: { canonical: "/components" },
};

export default function Page() {
  const posts = getPostsByCategory("components");

  return (
    <div className="min-h-svh">
      <div className="flex min-h-8 items-center px-4">
        <p className="font-mono text-sm/none font-medium tracking-wider text-muted-foreground">
          Component Showcase
        </p>
      </div>

      <div className="screen-line-before screen-line-after px-4 py-2">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Small details, real interactions.
        </h1>
      </div>

      <ComponentsViewToggle active="showcase" count={posts.length} />

      <div className="grid auto-rows-[minmax(--spacing(42),auto)] grid-cols-1 gap-1 p-1 sm:grid-cols-2 lg:grid-cols-3">
        <GridItem
          title="Apple Hello Effect"
          href="/components/apple-hello-effect"
          className="lg:row-span-2"
        >
          <AppleHelloShowcaseDemo />
        </GridItem>

        <GridItem title="Slide to Unlock" href="/components/slide-to-unlock">
          <RemountOnThemeChange>
            <SlideToUnlockDemo1 />
          </RemountOnThemeChange>
        </GridItem>

        <GridItem
          title="Theme Switcher"
          href="/components/theme-switcher-component"
        >
          <ThemeSwitcherShowcaseDemo />
        </GridItem>

        <GridItem
          title="Liquid Glass Slider"
          href="/components/liquid-glass-slider"
        >
          <LiquidGlassSliderShowcaseDemo />
        </GridItem>

        <GridItem
          title="Liquid Glass Dialog"
          href="/components/liquid-glass-dialog"
          className="overflow-hidden p-0 lg:row-span-2"
        >
          <LiquidGlassDialogShowcaseDemo />
        </GridItem>

        <GridItem
          title="Liquid Glass Button"
          href="/components/liquid-glass-button"
          className="overflow-hidden p-0 lg:col-span-2"
        >
          <LiquidGlassButtonShowcaseDemo />
        </GridItem>

        <GridItem
          title="Liquid Glass Menu"
          href="/components/liquid-glass-menu"
          className="overflow-hidden p-0"
        >
          <LiquidGlassMenuShowcaseDemo />
        </GridItem>

        <GridItem
          title="Liquid Glass Combobox"
          href="/components/liquid-glass-combobox"
          className="overflow-hidden p-0 lg:col-span-2"
        >
          <LiquidGlassComboboxShowcaseDemo />
        </GridItem>

        <GridItem
          title="Liquid Glass Checkbox"
          href="/components/liquid-glass-checkbox"
          className="overflow-hidden p-0"
        >
          <LiquidGlassCheckboxShowcaseDemo />
        </GridItem>

        <GridItem
          title="Liquid Glass Radio"
          href="/components/liquid-glass-radio"
          className="overflow-hidden p-0 lg:col-span-2"
        >
          <LiquidGlassRadioShowcaseDemo />
        </GridItem>

        <GridItem
          title="Dynamic Scroll Island TOC"
          href="/components/dynamic-scroll-island-toc"
          className="overflow-hidden p-0 sm:col-span-2 lg:col-span-2 lg:row-span-2"
        >
          <DynamicScrollIslandShowcaseDemo />
        </GridItem>

        <GridItem
          title="Collapsing TOC"
          href="/components/collapsing-toc"
          className="lg:row-span-2"
        >
          <CollapsingTocDemo1 />
        </GridItem>

        <GridItem
          title="Liquid Glass Searchbox"
          href="/components/liquid-glass-searchbox"
          className="lg:col-span-2"
        >
          <LiquidGlassSearchboxShowcaseDemo />
        </GridItem>

        <GridItem
          title="Liquid Glass Switch"
          href="/components/liquid-glass-switch"
        >
          <LiquidGlassSwitchDemo1 />
        </GridItem>

        <GridItem title="Status Button" href="/components/status-button">
          <StatusButtonShowcaseDemo />
        </GridItem>

        <GridItem
          title="Work Experience"
          href="/components/work-experience-component"
          className="items-start overflow-hidden sm:col-span-2 lg:col-span-2 lg:row-span-2"
        >
          <WorkExperienceDemo />
        </GridItem>

        <GridItem title="Status Indicator" href="/components/status-indicator">
          <StatusIndicatorDemo01 />
        </GridItem>

        <GridItem title="Command Box" href="/components/command-box">
          <CommandBoxShowcaseDemo />
        </GridItem>

        <GridItem title="GitHub Stars" href="/components/github-stars">
          <GitHubStarsDemo />
        </GridItem>

        <GridItem title="Text Bounds" href="/components/text-bounds">
          <TextBoundsDemo01 />
        </GridItem>

        <GridItem title="Kinetic Keyword" href="/components/kinetic-keyword">
          <KineticKeywordDemo01 />
        </GridItem>

        <GridItem title="Shimmering Text" href="/components/shimmering-text">
          <ShimmeringTextDemo2 />
        </GridItem>
      </div>

      <ComponentsSeparator />

      <RegistryCommandBar />

      <ComponentsSeparator />

      <ComponentsBuiltForBar />

      <div className="h-4" />
    </div>
  );
}
