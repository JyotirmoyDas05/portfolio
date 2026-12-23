"use client";

import {
  TextBounds,
  TextBoundsFan,
  TextBoundsItem,
} from "@/registry/text-bounds/text-bounds";

const DEMO_CARDS = [
  {
    title: "Call of Duty: Modern Warfare 4",
    image: "https://assets.jyotimoydas.in/images/about/cod-mw4.jpg",
  },
  {
    title: "Forza Horizon 5",
    image: "https://assets.jyotimoydas.in/images/about/forza-horizon-5.jpg",
  },
  {
    title: "THE FINALS",
    image: "https://assets.jyotimoydas.in/images/about/the-finals.jpg",
  },
  {
    title: "Battlefield 6",
    image: "https://assets.jyotimoydas.in/images/about/battlefield-6.jpg",
  },
] as const;

export default function TextBoundsDemo01() {
  return (
    <div className="mx-auto max-w-lg py-6">
      <TextBounds sound className="space-y-3 text-base/7 text-muted-foreground">
        <p>
          Designing{" "}
          <TextBoundsItem id="demo-interfaces" color="blue">
            tactile interfaces
          </TextBoundsItem>{" "}
          with{" "}
          <TextBoundsItem id="demo-physics" color="amber">
            spring physics
          </TextBoundsItem>{" "}
          and{" "}
          <TextBoundsItem id="demo-precision" color="teal">
            pixel-level craft
          </TextBoundsItem>
          .
        </p>

        <p>
          Hover{" "}
          <TextBoundsItem
            id="demo-card"
            color="gold"
            href="https://thefreecodesubculture.github.io/fcs-site/"
            cardPlacement="below"
            card={
              <div className="w-64 overflow-hidden rounded-2xl border border-black/15 bg-card shadow-2xl ring-1 ring-black/10 dark:border-white/15 dark:ring-white/10">
                <img
                  src="https://assets.jyotimoydas.in/images/about/fcs-og.jpg"
                  alt="Preview card"
                  className="aspect-[1200/630] w-full object-cover"
                />
              </div>
            }
          >
            link previews
          </TextBoundsItem>{" "}
          or fan out{" "}
          <TextBoundsItem
            id="demo-fan"
            color="pink"
            cardPlacement="above"
            card={<TextBoundsFan items={DEMO_CARDS} />}
          >
            favorite covers
          </TextBoundsItem>
          .
        </p>
      </TextBounds>
    </div>
  );
}
