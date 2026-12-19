"use client";

import { SlideToUnlock } from "@/registry/slide-to-unlock/slide-to-unlock";

export default function SlideToUnlockDemo4() {
  return (
    <SlideToUnlock className="max-w-72" disabled onConfirm={() => {}}>
      Slide to unlock
    </SlideToUnlock>
  );
}
