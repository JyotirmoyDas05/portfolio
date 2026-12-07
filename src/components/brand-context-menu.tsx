"use client";

import { ImageIcon, TypeIcon, WavesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useState } from "react";
import { toast } from "sonner";

import {
  requestCloseHalftoneGallery,
  requestOpenHalftoneGallery,
} from "@/lib/halftone-gallery-trigger";
import { copyText } from "@/utils/copy";

import { getMarkSVG, JyotirmoyMark } from "./jyotirmoy-mark";
import { getWordmarkSVG } from "./jyotirmoy-wordmark";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "./ui/context-menu";

export function BrandContextMenu({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const router = useRouter();
  const [galleryOpen, setGalleryOpen] = useState(false);

  const isGalleryCurrentlyOpen = () =>
    Boolean(
      document.querySelector(
        '[data-slot="halftone-gallery"][aria-hidden="false"]'
      )
    );

  const handleOpenChange = (open: boolean) => {
    if (!open) return;
    setGalleryOpen(isGalleryCurrentlyOpen());
  };

  return (
    <ContextMenu onOpenChange={handleOpenChange}>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>

      <ContextMenuContent className="w-64">
        <ContextMenuItem
          onClick={() => {
            const svg = getMarkSVG(resolvedTheme === "light" ? "#000" : "#fff");
            copyText(svg);
            toast.success("Copied Mark as SVG");
          }}
        >
          <JyotirmoyMark />
          Copy Mark as SVG
        </ContextMenuItem>

        <ContextMenuItem
          onClick={() => {
            const svg = getWordmarkSVG(
              resolvedTheme === "light" ? "#000" : "#fff"
            );
            copyText(svg);
            toast.success("Copied Logotype as SVG");
          }}
        >
          <TypeIcon />
          Copy Logotype as SVG
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem
          onClick={() => {
            if (isGalleryCurrentlyOpen()) {
              requestCloseHalftoneGallery();
            } else {
              requestOpenHalftoneGallery("context", () => router.push("/"));
            }
          }}
        >
          {galleryOpen ? <WavesIcon /> : <ImageIcon />}
          {galleryOpen ? "Back to Koi Pond" : "Halftone Gallery"}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
