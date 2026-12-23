"use client";

import { KineticKeyword } from "@/registry/kinetic-keyword/kinetic-keyword";

export default function KineticKeywordDemo01() {
  return (
    <div className="mx-auto max-w-lg space-y-3 py-6 text-base/7 text-muted-foreground">
      <p>
        I love <KineticKeyword accent="building">building</KineticKeyword> real
        tools across <KineticKeyword accent="web">web</KineticKeyword>,{" "}
        <KineticKeyword accent="android">Android</KineticKeyword>, and the{" "}
        <KineticKeyword accent="terminal">terminal</KineticKeyword>.
      </p>

      <p>
        Sweating{" "}
        <KineticKeyword accent="micro">micro-interactions</KineticKeyword> and{" "}
        <KineticKeyword accent="opensource">Opensource Stuff</KineticKeyword>{" "}
        that make software feel{" "}
        <KineticKeyword accent="alive">alive</KineticKeyword>.
      </p>
    </div>
  );
}
