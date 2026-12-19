"use client";

import { SlideToUnlock } from "@/registry/slide-to-unlock/slide-to-unlock";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function SlideToUnlockDemo2() {
  return (
    <SlideToUnlock
      className="max-w-72"
      pendingLabel="Unlocking"
      successLabel="Unlocked"
      resetAfter={2600}
      onConfirm={() => wait(1400)}
    >
      Slide to unlock
    </SlideToUnlock>
  );
}
