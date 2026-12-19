"use client";

import { SlideToUnlock } from "@/registry/slide-to-unlock/slide-to-unlock";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function SlideToUnlockDemo3() {
  return (
    <SlideToUnlock
      className="max-w-72"
      size="lg"
      variant="confirm"
      fillClassName="bg-emerald-500 text-white"
      pendingLabel="Sending"
      successLabel="Sent"
      resetAfter={2600}
      onConfirm={() => wait(1200)}
    >
      Slide to send $240
    </SlideToUnlock>
  );
}
