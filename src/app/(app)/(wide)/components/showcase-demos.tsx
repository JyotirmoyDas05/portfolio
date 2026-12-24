"use client";

import {
  BookmarkIcon,
  BriefcaseBusinessIcon,
  DiscIcon,
  DownloadIcon,
  HeartIcon,
  LayersIcon,
  Link2Icon,
  MoonStarIcon,
  PencilIcon,
  PlusIcon,
  QuoteIcon,
  RssIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SunMediumIcon,
  TextInitialIcon,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  type MotionProps,
} from "motion/react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useRef, useState } from "react";
import { TbPlus } from "react-icons/tb";
import { toast } from "sonner";

import { Icons } from "@/components/icons";
import { JyotirmoyMark } from "@/components/jyotirmoy-mark";
import { cn } from "@/lib/utils";
import {
  AppleHelloArabicEffect,
  AppleHelloEnglishEffect,
  AppleHelloFrenchEffect,
  AppleHelloHindiEffect,
} from "@/registry/apple-hello-effect/apple-hello-effect";
import {
  CommandBox,
  CommandBoxEmpty,
  CommandBoxFooter,
  CommandBoxGroup,
  CommandBoxInput,
  CommandBoxItem,
  CommandBoxLinkGroup,
  CommandBoxList,
  CommandBoxTrigger,
  type CommandKind,
  type CommandLinkItem,
} from "@/registry/command-box/command-box";
import {
  DynamicScrollIslandTOC,
  type TOCItem,
} from "@/registry/dynamic-scroll-island-toc/dynamic-scroll-island-toc";
import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";
import { LiquidGlassCheckbox } from "@/registry/liquid-glass-checkbox/liquid-glass-checkbox";
import { LiquidGlassCombobox } from "@/registry/liquid-glass-combobox/liquid-glass-combobox";
import {
  LiquidGlassDialog,
  LiquidGlassDialogClose,
  LiquidGlassDialogContent,
  LiquidGlassDialogDescription,
  LiquidGlassDialogFooter,
  LiquidGlassDialogTitle,
  LiquidGlassDialogTrigger,
} from "@/registry/liquid-glass-dialog/liquid-glass-dialog";
import { LiquidGlassGroup } from "@/registry/liquid-glass-group/liquid-glass-group";
import {
  LiquidGlassMenu,
  LiquidGlassMenuContent,
  LiquidGlassMenuItem,
  LiquidGlassMenuTrigger,
} from "@/registry/liquid-glass-menu/liquid-glass-menu";
import {
  LiquidGlassRadio,
  LiquidGlassRadioGroup,
} from "@/registry/liquid-glass-radio/liquid-glass-radio";
import { LiquidGlassSearchbox } from "@/registry/liquid-glass-searchbox/liquid-glass-searchbox";
import { LiquidGlassSlider } from "@/registry/liquid-glass-slider/liquid-glass-slider";
import {
  StatusButton,
  type StatusButtonVariant,
} from "@/registry/status-button/status-button";
import { ThemeSwitcher } from "@/registry/theme-switcher/theme-switcher";

export function RemountOnThemeChange({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { resolvedTheme } = useTheme();

  return (
    <div
      key={resolvedTheme ?? "system"}
      className={cn("flex w-full items-center justify-center", className)}
      {...props}
    />
  );
}

const HELLO_SEQUENCE = [
  { id: "english", Component: AppleHelloEnglishEffect, speed: 1 },
  { id: "hindi", Component: AppleHelloHindiEffect, speed: 1 },
  { id: "french", Component: AppleHelloFrenchEffect, speed: 0.9 },
  { id: "arabic", Component: AppleHelloArabicEffect, speed: 0.9 },
] as const;

export function AppleHelloShowcaseDemo() {
  const [index, setIndex] = useState(0);
  const [replay, setReplay] = useState(0);
  const current = HELLO_SEQUENCE[index];
  const HelloComponent = current.Component;

  const advance = useCallback(() => {
    setIndex((prev) => (prev + 1) % HELLO_SEQUENCE.length);
  }, []);

  return (
    <button
      type="button"
      onClick={() => setReplay((v) => v + 1)}
      aria-label="Replay hello animation"
      className="flex h-full min-h-48 w-full cursor-pointer items-center justify-center rounded-md text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <AnimatePresence mode="wait">
        <HelloComponent
          key={`${current.id}-${replay}`}
          className="h-20 max-w-full sm:h-24"
          speed={current.speed}
          onAnimationComplete={advance}
        />
      </AnimatePresence>
    </button>
  );
}

export function ThemeSwitcherShowcaseDemo() {
  return (
    <div className="flex flex-col items-center gap-4">
      <ThemeSwitcher />
      <ThemeSwitcher variant="toggle" sound />
    </div>
  );
}

function useContainerWidth(defaultWidth: number, min: number, max: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(defaultWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const next = Math.round(Math.min(max, Math.max(min, el.clientWidth - 8)));
      setWidth((prev) => (prev === next ? prev : next));
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [min, max]);

  return { ref, width };
}

export function LiquidGlassSliderShowcaseDemo() {
  const { ref, width } = useContainerWidth(260, 180, 290);

  return (
    <div ref={ref} className="flex w-full items-center justify-center">
      <LiquidGlassSlider defaultValue={38} width={width} />
    </div>
  );
}

export function LiquidGlassMenuShowcaseDemo() {
  return (
    <div className="relative isolate flex h-full min-h-42 w-full items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
      >
        {DIALOG_CELLS.map((cell) => (
          <span
            key={cell.id}
            className="relative size-10"
            style={{ opacity: cell.opacity }}
          >
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>

      <LiquidGlassMenu>
        <LiquidGlassMenuTrigger icon={<SlidersHorizontalIcon />}>
          Options
        </LiquidGlassMenuTrigger>
        <LiquidGlassMenuContent width={205}>
          <LiquidGlassMenuItem
            icon={<HeartIcon />}
            onSelect={() => toast.success("Added to Favorites")}
          >
            Favorite
          </LiquidGlassMenuItem>
          <LiquidGlassMenuItem
            icon={<DownloadIcon />}
            onSelect={() => toast.success("Download started")}
          >
            Download
          </LiquidGlassMenuItem>
          <LiquidGlassMenuItem
            icon={<Link2Icon />}
            onSelect={() => toast.success("Link copied")}
          >
            Copy Link
          </LiquidGlassMenuItem>
        </LiquidGlassMenuContent>
      </LiquidGlassMenu>
    </div>
  );
}

const COMBOBOX_SIZES = ["Small", "Medium", "Large"] as const;

export function LiquidGlassComboboxShowcaseDemo() {
  const [size, setSize] = useState<string>("Small");

  return (
    <div className="relative isolate flex h-full min-h-42 w-full items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
      >
        {DIALOG_CELLS.map((cell) => (
          <span
            key={cell.id}
            className="relative size-10"
            style={{ opacity: cell.opacity }}
          >
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>

      <LiquidGlassCombobox
        aria-label="Size"
        options={COMBOBOX_SIZES}
        value={size}
        onValueChange={setSize}
        width={190}
      />
    </div>
  );
}

export function LiquidGlassCheckboxShowcaseDemo() {
  const [sound, setSound] = useState(true);
  const [haptics, setHaptics] = useState(false);

  return (
    <div className="relative isolate flex h-full min-h-42 w-full items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
      >
        {DIALOG_CELLS.map((cell) => (
          <span
            key={cell.id}
            className="relative size-10"
            style={{ opacity: cell.opacity }}
          >
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-2.5">
        <LiquidGlassCheckbox
          checked={sound}
          onCheckedChange={setSound}
          label="UI sound effects"
        />
        <LiquidGlassCheckbox
          checked={haptics}
          onCheckedChange={setHaptics}
          label="Spring haptics"
        />
      </div>
    </div>
  );
}

export function LiquidGlassRadioShowcaseDemo() {
  const [quality, setQuality] = useState("lossless");

  return (
    <div className="relative isolate flex h-full min-h-42 w-full items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
      >
        {DIALOG_CELLS.map((cell) => (
          <span
            key={cell.id}
            className="relative size-10"
            style={{ opacity: cell.opacity }}
          >
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>

      <LiquidGlassRadioGroup
        orientation="horizontal"
        value={quality}
        onValueChange={setQuality}
        className="justify-center gap-x-4 gap-y-2.5 px-2 sm:gap-5"
      >
        <LiquidGlassRadio value="standard" label="Standard" />
        <LiquidGlassRadio value="lossless" label="Lossless" />
        <LiquidGlassRadio value="hires" label="Hi-Res" />
      </LiquidGlassRadioGroup>
    </div>
  );
}

export function LiquidGlassSearchboxShowcaseDemo() {
  const [query, setQuery] = useState("");
  const { ref, width } = useContainerWidth(360, 220, 420);

  return (
    <div ref={ref} className="flex w-full items-center justify-center">
      <LiquidGlassSearchbox
        value={query}
        onChange={setQuery}
        onClear={() => setQuery("")}
        placeholder="Find components..."
        width={width}
        height={50}
      />
    </div>
  );
}

const TICKS = Array.from({ length: 61 }, (_, i) => ({
  id: `tick-${i}`,
  major: i % 5 === 0,
}));

export function LiquidGlassButtonShowcaseDemo() {
  return (
    <div className="relative flex h-full min-h-42 w-full items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 flex -translate-y-1/2 items-center justify-between px-4"
        style={{
          maskImage:
            "linear-gradient(to right, transparent, black 18%, black 82%, transparent)",
        }}
      >
        {TICKS.map((tick) => (
          <span
            key={tick.id}
            className={
              tick.major
                ? "h-5 w-px bg-black/15 dark:bg-white/15"
                : "h-2.5 w-px bg-black/8 dark:bg-white/8"
            }
          />
        ))}
      </div>

      <LiquidGlassGroup className="flex flex-wrap items-center justify-center gap-2 px-2 sm:gap-2.5">
        <LiquidGlassButton
          size="lg"
          className="w-12 !px-0"
          icon={<PlusIcon className="size-4" />}
          aria-label="Add"
        />
        <LiquidGlassButton size="lg">Hold and drag</LiquidGlassButton>
        <LiquidGlassButton
          material="tinted"
          size="lg"
          className="w-12 bg-red-500 !px-0 text-white"
          icon={<DiscIcon className="size-4" />}
          aria-label="Record"
        />
      </LiquidGlassGroup>
    </div>
  );
}

const COLS = 13;
const ROWS = 7;

const fade = (col: number, row: number) => {
  const distance = Math.hypot(
    (col - (COLS - 1) / 2) / (COLS / 2),
    (row - (ROWS - 1) / 2) / (ROWS / 2)
  );
  return Math.min(1, Math.max(0, (1 - distance) / 0.45));
};

const DIALOG_CELLS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  return { id: `${row}-${col}`, opacity: fade(col, row) };
});

export function LiquidGlassDialogShowcaseDemo() {
  const [name, setName] = useState("Spring launch");

  return (
    <div className="relative isolate flex h-full min-h-60 w-full items-center justify-center overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
      >
        {DIALOG_CELLS.map((cell) => (
          <span
            key={cell.id}
            className="relative size-10"
            style={{ opacity: cell.opacity }}
          >
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>

      <LiquidGlassDialog>
        <LiquidGlassDialogTrigger
          size="lg"
          icon={<PencilIcon />}
          iconPosition="start"
        >
          {name}
        </LiquidGlassDialogTrigger>
        <LiquidGlassDialogContent>
          <LiquidGlassDialogTitle>Rename Board</LiquidGlassDialogTitle>
          <LiquidGlassDialogDescription>
            Everyone on the team will see the new name.
          </LiquidGlassDialogDescription>
          <form
            method="dialog"
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              const next = String(
                new FormData(event.currentTarget).get("name") ?? ""
              ).trim();
              if (next) setName(next);
            }}
          >
            <input
              name="name"
              aria-label="Board name"
              defaultValue={name}
              required
              autoComplete="off"
              className="-mx-2 h-12 rounded-full bg-current/8 px-5 text-base outline-none placeholder:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF] sm:text-[15px]"
            />
            <LiquidGlassDialogFooter>
              <LiquidGlassDialogClose>Cancel</LiquidGlassDialogClose>
              <LiquidGlassDialogClose type="submit" variant="solid">
                Save
              </LiquidGlassDialogClose>
            </LiquidGlassDialogFooter>
          </form>
        </LiquidGlassDialogContent>
      </LiquidGlassDialog>
    </div>
  );
}

const MENU_LINKS: CommandLinkItem[] = [
  { title: "Portfolio", href: "/", icon: JyotirmoyMark },
  { title: "Components", href: "/components", icon: Icons.react },
  { title: "Blog", href: "/blog", icon: RssIcon },
];

const PORTFOLIO_LINKS: CommandLinkItem[] = [
  { title: "About", href: "/#about", icon: TextInitialIcon },
  { title: "Testimonials", href: "/#testimonials", icon: QuoteIcon },
  { title: "Tech Stack", href: "/#stack", icon: LayersIcon },
  { title: "Experience", href: "/#experience", icon: BriefcaseBusinessIcon },
  { title: "Projects", href: "/#projects", icon: BookmarkIcon },
  { title: "Certificates", href: "/#certificates", icon: ShieldCheckIcon },
];

const OTHER_LINKS: CommandLinkItem[] = [
  { title: "Sponsors", href: "/sponsors", icon: HeartIcon },
  { title: "RSS Feed", href: "/rss", icon: RssIcon, openInNewTab: true },
];

const COMMAND_META_MAP = new Map<string, { commandKind: CommandKind }>([
  ["Light", { commandKind: "command" }],
  ["Dark", { commandKind: "command" }],
  ["Auto", { commandKind: "command" }],
]);

// Local state only so Ctrl+K keeps triggering the site command menu
export function CommandBoxShowcaseDemo() {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [open, setOpen] = useState(false);

  const handleOpenLink = useCallback(
    (href: string, openInNewTab = false) => {
      setOpen(false);
      if (openInNewTab) {
        window.open(href, "_blank", "noopener");
      } else {
        router.push(href);
      }
    },
    [router]
  );

  const handleThemeChange = useCallback(
    (theme: "light" | "dark" | "system") => {
      setOpen(false);
      setTheme(theme);
      toast.success(`Theme changed to ${theme}`);
    },
    [setTheme]
  );

  return (
    <>
      <CommandBoxTrigger onClick={() => setOpen(true)} />

      <CommandBox open={open} onOpenChange={setOpen}>
        <CommandBoxInput placeholder="Type a command or search..." />

        <CommandBoxList>
          <CommandBoxEmpty>No results found.</CommandBoxEmpty>

          <CommandBoxLinkGroup
            heading="Menu"
            links={MENU_LINKS}
            onLinkSelect={handleOpenLink}
          />

          <CommandBoxLinkGroup
            heading="Portfolio"
            links={PORTFOLIO_LINKS}
            onLinkSelect={handleOpenLink}
          />

          <CommandBoxGroup heading="Theme">
            <CommandBoxItem
              keywords={["theme"]}
              onSelect={() => handleThemeChange("light")}
            >
              <SunMediumIcon />
              Light
            </CommandBoxItem>
            <CommandBoxItem
              keywords={["theme"]}
              onSelect={() => handleThemeChange("dark")}
            >
              <MoonStarIcon />
              Dark
            </CommandBoxItem>
            <CommandBoxItem
              keywords={["theme"]}
              onSelect={() => handleThemeChange("system")}
            >
              <Icons.contrast />
              Auto
            </CommandBoxItem>
          </CommandBoxGroup>

          <CommandBoxLinkGroup
            heading="Other"
            links={OTHER_LINKS}
            onLinkSelect={handleOpenLink}
          />
        </CommandBoxList>

        <CommandBoxFooter
          logo={<JyotirmoyMark className="size-6 text-muted-foreground" />}
          commandMetaMap={COMMAND_META_MAP}
        />
      </CommandBox>
    </>
  );
}

const STATUS_TABS: { name: string; value: StatusButtonVariant | undefined }[] =
  [
    { name: "Normal", value: undefined },
    { name: "Loading", value: "loading" },
    { name: "Success", value: "success" },
    { name: "Error", value: "error" },
  ];

export function StatusButtonShowcaseDemo() {
  const [tab, setTab] = useState(STATUS_TABS[0]);

  const handleNext = useCallback(() => {
    setTab((prev) => {
      const idx = STATUS_TABS.findIndex((t) => t.value === prev.value);
      return STATUS_TABS[(idx + 1) % STATUS_TABS.length];
    });
  }, []);

  useEffect(() => {
    const interval = setInterval(handleNext, 5000);
    return () => clearInterval(interval);
  }, [handleNext]);

  return (
    <div className="flex flex-col items-center gap-4">
      <StatusButton
        icon={<TbPlus strokeWidth={3.2} className="size-5" />}
        variant={tab.value}
        onClick={handleNext}
        text={{
          loading: "Processing...",
          success: "Complete",
          error: "Failed",
        }}
      >
        Submit
      </StatusButton>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {STATUS_TABS.map((item) => (
          <button
            type="button"
            key={item.name}
            onClick={() => setTab(item)}
            className={cn(
              "relative cursor-pointer overflow-hidden rounded-full border border-edge bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
              tab.value === item.value &&
                "border-border bg-accent text-foreground"
            )}
          >
            {tab.value === item.value && (
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-foreground/10"
                initial={{ clipPath: "inset(0 100% 0 0)" }}
                animate={{ clipPath: "inset(0 0% 0 0)" }}
                transition={{ duration: 5, ease: "linear" }}
              />
            )}
            <span className="relative">{item.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const TOC_DATA: TOCItem[] = [
  { name: "All" },
  { name: "Grass", value: "grass" },
  { name: "Cat", value: "cat" },
  { name: "Mountain", value: "mountain" },
  { name: "Ocean", value: "ocean" },
  { name: "Flower", value: "flower" },
];

const TOC_IMAGES: Record<string, string[]> = {
  grass: [
    "https://images.unsplash.com/photo-1589496933738-f5c27bc146e3?q=70&w=500",
    "https://images.unsplash.com/photo-1526392587392-d1627b6c134a?q=70&w=500",
    "https://images.unsplash.com/photo-1609311630949-72f6a4c2acbb?q=70&w=500",
  ],
  cat: [
    "https://images.unsplash.com/photo-1595433707802-6b2626ef1c91?q=70&w=500",
    "https://images.unsplash.com/photo-1611267254323-4db7b39c732c?q=70&w=500",
    "https://images.unsplash.com/photo-1594473198611-9ef233fc7850?q=70&w=500",
  ],
  mountain: [
    "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=70&w=500",
    "https://images.unsplash.com/photo-1519681393784-d120267933ba?q=70&w=500",
    "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?q=70&w=500",
  ],
  ocean: [
    "https://images.unsplash.com/photo-1505118380757-91f5f5632de0?q=70&w=500",
    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=70&w=500",
    "https://images.unsplash.com/photo-1518837695005-2083093ee35b?q=70&w=500",
  ],
  flower: [
    "https://images.unsplash.com/photo-1490750967868-88aa4486c946?q=70&w=500",
    "https://images.unsplash.com/photo-1606041008023-472dfb5e530f?q=70&w=500",
    "https://images.unsplash.com/photo-1516205651411-aef33a44f7c2?q=70&w=500",
  ],
};

const ALL_TOC_IMAGES = Object.values(TOC_IMAGES).flat();

const islandAnimation: MotionProps = {
  variants: {
    hidden: { maskPosition: "0% 150%", filter: "blur(10px)", opacity: 0.5 },
    show: { maskPosition: "0% 0%", filter: "blur(0px)", opacity: 1 },
  },
  initial: "hidden",
  animate: "show",
  exit: "hidden",
};

export function DynamicScrollIslandShowcaseDemo() {
  const [active, _setActive] = useState(TOC_DATA[0]);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  function setActive(val: TOCItem) {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    if (!val.value) {
      _setActive(val);
      return;
    }
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      _setActive(val);
    }, 400);
  }

  const filteredImages = active.value
    ? TOC_IMAGES[active.value]
    : ALL_TOC_IMAGES;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-md p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            "radial-gradient(circle, currentColor 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      />

      <MotionConfig transition={{ duration: 0.8 }}>
        <div className="relative flex justify-center">
          <DynamicScrollIslandTOC
            data={TOC_DATA}
            value={active}
            setValue={setActive}
            containerRef={scrollContainerRef}
            layoutPrefix="showcase-toc"
          />
        </div>

        <div
          ref={scrollContainerRef}
          className="mt-4 h-64 overflow-y-auto rounded-xl pr-1"
        >
          <AnimatePresence mode="popLayout">
            <motion.div
              key={active.value ?? active.name}
              className={cn(
                "grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-3",
                "mask-[linear-gradient(to_bottom,black_0%,black_50%,transparent_100%)] mask-size-[100%_300%] mask-no-repeat"
              )}
              {...islandAnimation}
            >
              {filteredImages.map((url, idx) => (
                <div
                  key={`${active.value ?? active.name}-${url}`}
                  className="relative aspect-square overflow-hidden rounded-xl"
                >
                  {/* biome-ignore lint/performance/noImgElement: external Unsplash demo URLs */}
                  <img
                    src={url}
                    className="absolute inset-0 h-full w-full object-cover"
                    alt={`${active.name} ${idx + 1}`}
                  />
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </MotionConfig>
    </div>
  );
}
