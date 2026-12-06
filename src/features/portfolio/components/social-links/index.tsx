import type React from "react";

import { EntryStageScope } from "@/components/entry-reveal-guard";

import { getGitHubContributions } from "../../data/github-contributions";
import { SOCIAL_LINKS } from "../../data/social-links";
import { getSocialProfiles } from "../../data/social-profiles";
import { Panel } from "../panel";
import { SocialLinksGrid } from "./social-links-grid";

export function SocialLinks() {
  const contributions = getGitHubContributions();
  const profiles = getSocialProfiles();

  return (
    <EntryStageScope
      stage="links"
      waitAfterStage="details"
      staggerMs={80}
      waitForImages
      maxImageWaitMs={850}
    >
      <Panel
        className="entry-trace relative z-30"
        style={{ "--trace-delay": "190ms" } as React.CSSProperties}
      >
        <h2 className="sr-only">Social Links</h2>

        <SocialLinksGrid
          links={SOCIAL_LINKS}
          contributions={contributions}
          profiles={profiles}
        />
      </Panel>
    </EntryStageScope>
  );
}
