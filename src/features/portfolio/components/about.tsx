import type React from "react";

import { AboutInteractive } from "./about-interactive";
import { Panel, PanelContent, PanelHeader, PanelTitle } from "./panel";

export function About() {
  return (
    <Panel
      id="about"
      className="entry-trace relative z-20"
      style={{ "--trace-delay": "270ms" } as React.CSSProperties}
    >
      <PanelHeader
        className="entry-trace"
        style={{ "--trace-delay": "290ms" } as React.CSSProperties}
      >
        <PanelTitle className="entry-stage-item">About</PanelTitle>
      </PanelHeader>

      <PanelContent className="entry-stage-item">
        <AboutInteractive />
      </PanelContent>
    </Panel>
  );
}
