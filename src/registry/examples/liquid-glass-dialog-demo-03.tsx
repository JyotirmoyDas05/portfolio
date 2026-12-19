"use client";

import { FileEditIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { LiquidGlassButton } from "@/registry/liquid-glass-button/liquid-glass-button";
import {
  createAlertDialogController,
  LiquidGlassDialog,
  LiquidGlassDialogClose,
  LiquidGlassDialogContent,
  LiquidGlassDialogDescription,
  LiquidGlassDialogFooter,
  LiquidGlassDialogTitle,
} from "@/registry/liquid-glass-dialog/liquid-glass-dialog";

const SAID = {
  save: "Saved and closed",
  discard: "Closed without saving",
} as const;

export default function LiquidGlassDialogDemo3() {
  const [close] = useState(() => createAlertDialogController());
  const [said, setSaid] = useState<keyof typeof SAID | null>(null);

  const ask = async () => {
    const { returnValue } = await close.open();
    if (returnValue === "save" || returnValue === "discard") {
      setSaid(returnValue);
    }
  };

  return (
    <div className="flex h-64 w-full items-center justify-center">
      {said ? (
        <LiquidGlassButton
          size="lg"
          icon={<FileEditIcon className="size-4" />}
          iconPosition="start"
          onClick={() => setSaid(null)}
        >
          {SAID[said]}
        </LiquidGlassButton>
      ) : (
        <LiquidGlassButton
          size="lg"
          icon={<XIcon className="size-4" />}
          iconPosition="start"
          onClick={() => void ask()}
        >
          Close Draft
        </LiquidGlassButton>
      )}

      <LiquidGlassDialog alert controller={close}>
        <LiquidGlassDialogContent>
          <LiquidGlassDialogTitle>
            Save the changes to &ldquo;Spring launch&rdquo;?
          </LiquidGlassDialogTitle>
          <LiquidGlassDialogDescription>
            If you don&apos;t, they will be lost.
          </LiquidGlassDialogDescription>
          <LiquidGlassDialogFooter>
            <LiquidGlassDialogClose>Cancel</LiquidGlassDialogClose>
            <LiquidGlassDialogClose variant="destructive" value="discard">
              Don&apos;t Save
            </LiquidGlassDialogClose>
            <LiquidGlassDialogClose variant="solid" value="save">
              Save
            </LiquidGlassDialogClose>
          </LiquidGlassDialogFooter>
        </LiquidGlassDialogContent>
      </LiquidGlassDialog>
    </div>
  );
}
