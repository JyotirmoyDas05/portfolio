import type React from "react";
import { Suspense } from "react";

import { getGitHubContributions } from "../../data/github-contributions";
import { Panel } from "../panel";
import { GitHubContributionFallback, GitHubContributionGraph } from "./graph";

export function GitHubContributions() {
  const contributions = getGitHubContributions();

  return (
    <Panel
      className="entry-trace"
      style={{ "--trace-delay": "310ms" } as React.CSSProperties}
    >
      <h2 className="sr-only">GitHub Contributions</h2>

      <div className="entry-stage-item">
        <Suspense fallback={<GitHubContributionFallback />}>
          <GitHubContributionGraph contributions={contributions} />
        </Suspense>
      </div>
    </Panel>
  );
}
