import type { Metadata } from "next";
import Link from "next/link";
import { ViewTransition } from "react";

import {
  ComponentsBuiltForBar,
  ComponentsSeparator,
  RegistryCommandBar,
} from "@/components/components-registry-bar";
import { ComponentsViewToggle } from "@/components/components-view-toggle";
import { ComponentIcon } from "@/components/icons";
import { registryConfig } from "@/config/registry";
import { getPostsByCategory } from "@/features/blog/data/posts";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Components",
  description: "A collection of reusable components.",
  alternates: { canonical: "/components/list" },
};

export default function Page() {
  const posts = getPostsByCategory("components");

  return (
    <div className="min-h-svh">
      <div className="screen-line-after px-4">
        <h1 className="text-3xl font-semibold">Components</h1>
      </div>

      <div className="p-4">
        <p className="font-mono text-sm text-balance text-muted-foreground">
          {metadata.description} <span className="max-md:block" />
          <a
            className="whitespace-nowrap underline-offset-4 hover:underline"
            href={`https://ui.shadcn.com/docs/directory?q=${registryConfig.namespace}&utm_source=jyotimoydas.in&utm_medium=referral&utm_campaign=components`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Trusted registry
          </a>{" "}
          for shadcn/ui.
        </p>
      </div>

      <RegistryCommandBar />

      <ComponentsSeparator />

      <ComponentsViewToggle active="list" count={posts.length} />

      <div className="relative">
        <div className="absolute inset-0 -z-1 grid grid-cols-1 gap-2 max-sm:hidden sm:grid-cols-2">
          <div className="border-r border-edge" />
          <div className="border-l border-edge" />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {posts
            .slice()
            .sort((a, b) =>
              a.metadata.title.localeCompare(b.metadata.title, "en", {
                sensitivity: "base",
              })
            )
            .map((post) => (
              <Link
                key={post.slug}
                href={`/components/${post.slug}`}
                className={cn(
                  "group/post flex items-center gap-4 p-4 transition-[background-color] ease-out hover:bg-accent2",
                  "max-sm:screen-line-before max-sm:screen-line-after",
                  "sm:nth-[2n+1]:screen-line-before sm:nth-[2n+1]:screen-line-after"
                )}
              >
                <div
                  className="flex size-6 shrink-0 items-center justify-center rounded-lg border border-muted-foreground/15 bg-muted ring-1 ring-edge ring-offset-1 ring-offset-background"
                  aria-hidden
                >
                  <ComponentIcon
                    className="pointer-events-none size-4 text-muted-foreground"
                    variant={post.metadata.icon}
                  />
                </div>

                <ViewTransition name={`component-title-${post.slug}`}>
                  <h2 className="leading-snug font-medium text-balance underline-offset-4 group-hover/post:underline">
                    {post.metadata.title}
                  </h2>
                </ViewTransition>
                {(post.metadata.new || post.metadata.isRecentlyCreated) && (
                  <span className="flex -translate-x-1 translate-y-px items-center justify-center">
                    <span className="flex size-2 rounded-sm bg-info" />
                    <span className="sr-only">New</span>
                  </span>
                )}
                {!post.metadata.new &&
                  !post.metadata.isRecentlyCreated &&
                  post.metadata.isRecentlyUpdated && (
                    <span className="flex -translate-x-1 translate-y-px items-center justify-center">
                      <span className="relative flex size-2">
                        <span className="absolute inline-flex size-full animate-ping rounded-sm bg-info opacity-75" />
                        <span className="relative inline-flex size-2 rounded-sm bg-info" />
                      </span>
                      <span className="sr-only">Updated</span>
                    </span>
                  )}
              </Link>
            ))}
        </div>
      </div>

      <ComponentsSeparator />

      <ComponentsBuiltForBar />

      <div className="h-4" />
    </div>
  );
}
