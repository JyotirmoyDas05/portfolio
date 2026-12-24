"use client";

import Image from "next/image";
import { useEffect } from "react";

import { KineticKeyword } from "@/registry/kinetic-keyword/kinetic-keyword";
import {
  TextBounds,
  TextBoundsFan,
  TextBoundsItem,
} from "@/registry/text-bounds/text-bounds";

const ABOUT_ASSETS_BASE = "https://assets.jyotimoydas.in/images/about";

const GAMES = [
  {
    title: "Call of Duty: Modern Warfare 4",
    image: `${ABOUT_ASSETS_BASE}/cod-mw4.jpg`,
  },
  {
    title: "Forza Horizon 5",
    image: `${ABOUT_ASSETS_BASE}/forza-horizon-5.jpg`,
  },
  {
    title: "THE FINALS",
    image: `${ABOUT_ASSETS_BASE}/the-finals.jpg`,
  },
  {
    title: "Battlefield 6",
    image: `${ABOUT_ASSETS_BASE}/battlefield-6.jpg`,
  },
] as const;

const FCS_SITE_URL = "https://thefreecodesubculture.github.io/fcs-site/";
const FCS_OG_IMAGE = `${ABOUT_ASSETS_BASE}/fcs-og.jpg`;

function FcsPreviewCard() {
  return (
    <div className="w-[min(260px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-black/15 bg-card shadow-2xl ring-1 ring-black/10 sm:w-[300px] dark:border-white/15 dark:ring-white/10">
      <Image
        src={FCS_OG_IMAGE}
        alt="The Free Code Subculture"
        width={1200}
        height={630}
        className="aspect-[1200/630] w-full object-cover"
        unoptimized
      />
    </div>
  );
}

export function AboutInteractive() {
  useEffect(() => {
    for (const src of [FCS_OG_IMAGE, ...GAMES.map((g) => g.image)]) {
      const img = new window.Image();
      img.src = src;
    }
  }, []);

  return (
    <TextBounds
      sound
      className="space-y-3.5 text-[15px] leading-relaxed text-muted-foreground sm:text-base/7"
    >
      <p>
        Hey, I&apos;m{" "}
        <strong className="font-semibold text-foreground">Jyotirmoy</strong>, a
        CS undergrad and{" "}
        <TextBoundsItem id="engineer" color="blue">
          full-stack engineer
        </TextBoundsItem>{" "}
        based in{" "}
        <TextBoundsItem id="location" color="amber">
          Guwahati, India
        </TextBoundsItem>
        .
      </p>

      <p>
        I love <KineticKeyword accent="building">building</KineticKeyword> real
        tools across <KineticKeyword accent="web">web</KineticKeyword>,{" "}
        <KineticKeyword accent="android">Android</KineticKeyword>, and the{" "}
        <KineticKeyword accent="terminal">terminal</KineticKeyword> — usually
        starting from my own daily headaches.
      </p>

      <p>
        I obsess over{" "}
        <KineticKeyword accent="micro">micro-interactions</KineticKeyword> and
        tactile details that make software feel{" "}
        <KineticKeyword accent="alive">alive</KineticKeyword>.
      </p>

      <p>
        Previously an R&amp;D intern at{" "}
        <TextBoundsItem id="iitg" color="teal">
          IIT Guwahati
        </TextBoundsItem>
        , now maintaining &amp; mentoring{" "}
        <KineticKeyword accent="opensource">Opensource Stuff</KineticKeyword> at{" "}
        <TextBoundsItem
          id="fcs"
          color="gold"
          href={FCS_SITE_URL}
          cardPlacement="below"
          card={<FcsPreviewCard />}
        >
          TheFreeCodeSubculture
        </TextBoundsItem>
        . Off the clock, I play{" "}
        <TextBoundsItem
          id="games"
          color="pink"
          cardPlacement="above"
          card={<TextBoundsFan items={GAMES} />}
        >
          video games
        </TextBoundsItem>
        .
      </p>
    </TextBounds>
  );
}
