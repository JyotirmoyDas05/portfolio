import type React from "react";

import { EntryStageScope } from "@/components/entry-reveal-guard";

import { SOCIAL_LINKS } from "../../data/social-links";
import { Panel } from "../panel";
import { SocialLinkItem } from "./social-link-item";

export function SocialLinks() {
  return (
    <EntryStageScope
      stage="links"
      waitAfterStage="details"
      staggerMs={80}
      waitForImages
      maxImageWaitMs={850}
    >
      <Panel
        className="entry-trace"
        style={{ "--trace-delay": "190ms" } as React.CSSProperties}
      >
        <h2 className="sr-only">Social Links</h2>

        <div className="relative">
          <div
            className="pointer-events-none absolute inset-0 -z-1 grid grid-cols-1 gap-4 max-sm:hidden sm:grid-cols-2"
            style={{ "--trace-delay": "220ms" } as React.CSSProperties}
          >
            <div className="entry-divider-y border-r border-edge"></div>
            <div className="entry-divider-y border-l border-edge"></div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {SOCIAL_LINKS.map((link, index) => {
              return <SocialLinkItem key={index} index={index} {...link} />;
            })}
          </div>
        </div>
      </Panel>
    </EntryStageScope>
  );
}
