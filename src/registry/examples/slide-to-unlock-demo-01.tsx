"use client";

import { SlideToUnlock } from "@/registry/slide-to-unlock/slide-to-unlock";

export default function SlideToUnlockDemo1() {
  return (
    <SlideToUnlock
      className="max-w-72"
      size="xl"
      fill={false}
      mirror
      fillClassName="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
      successLabel="Unlocked"
      resetAfter={2600}
      onConfirm={() => {}}
    >
      Slide to unlock
    </SlideToUnlock>
  );
}
