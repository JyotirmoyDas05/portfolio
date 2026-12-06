import type React from "react";

import { Markdown } from "@/components/markdown";
import { ProseMono } from "@/components/ui/typography";
import { USER } from "@/features/portfolio/data/user";

import { Panel, PanelContent, PanelHeader, PanelTitle } from "./panel";

export function About() {
  return (
    <Panel
      id="about"
      className="entry-trace"
      style={{ "--trace-delay": "270ms" } as React.CSSProperties}
    >
      <PanelHeader
        className="entry-trace"
        style={{ "--trace-delay": "290ms" } as React.CSSProperties}
      >
        <PanelTitle className="entry-stage-item">About</PanelTitle>
      </PanelHeader>

      <PanelContent className="entry-stage-item">
        <ProseMono>
          <Markdown>{USER.about}</Markdown>
        </ProseMono>
      </PanelContent>
    </Panel>
  );
}
