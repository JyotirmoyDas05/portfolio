"use client";

import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { Project } from "../../types/projects";
import { ProjectItem } from "./project-item";

const INITIAL_VISIBLE_COUNT = 2;

export function ProjectsGrid({ projects }: { projects: Project[] }) {
  const [isExpanded, setIsExpanded] = useState(false);

  const hasMore = projects.length > INITIAL_VISIBLE_COUNT;
  const firstRowProjects = projects.slice(0, INITIAL_VISIBLE_COUNT);
  const previewRowProjects = projects.slice(
    INITIAL_VISIBLE_COUNT,
    INITIAL_VISIBLE_COUNT + 2
  );

  const isOdd = projects.length % 2 === 1;
  const pairedProjects = isOdd ? projects.slice(0, -1) : projects;
  const lastOddProject = isOdd ? projects[projects.length - 1] : null;

  if (!hasMore || isExpanded) {
    return (
      <>
        <div className="py-4">
          {pairedProjects.length > 0 && (
            <div className="relative">
              <div className="pointer-events-none absolute inset-0 -z-1 grid grid-cols-1 gap-4 max-sm:hidden sm:grid-cols-2">
                <div className="border-r border-edge" />
                <div className="border-l border-edge" />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {pairedProjects.map((project) => (
                  <ProjectItem
                    key={project.id}
                    project={project}
                    className={cn(
                      "max-sm:screen-line-before max-sm:screen-line-after",
                      "sm:nth-[2n+1]:screen-line-before sm:nth-[2n+1]:screen-line-after"
                    )}
                  />
                ))}
              </div>
            </div>
          )}

          {/* center lone odd card at matching width */}
          {lastOddProject && (
            <div
              className={cn(
                "screen-line-before screen-line-after flex justify-center",
                pairedProjects.length > 0 && "mt-4"
              )}
            >
              <ProjectItem
                project={lastOddProject}
                className="w-full sm:w-[calc(50%-0.5rem)] sm:border-x sm:border-edge"
              />
            </div>
          )}
        </div>

        {hasMore && (
          <div className="screen-line-before flex justify-center py-2">
            <Button
              variant="default"
              onClick={() => setIsExpanded(false)}
              aria-expanded={true}
              className="rounded-full px-4"
            >
              Show less
              <ChevronDownIcon className="rotate-180" aria-hidden="true" />
            </Button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="pt-4">
      <div className="relative">
        <div className="pointer-events-none absolute inset-0 -z-1 grid grid-cols-1 gap-4 max-sm:hidden sm:grid-cols-2">
          <div className="border-r border-edge" />
          <div className="border-l border-edge" />
        </div>

        {/* Row 1: fully visible */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {firstRowProjects.map((project) => (
            <ProjectItem
              key={project.id}
              project={project}
              className={cn(
                "max-sm:screen-line-before max-sm:screen-line-after",
                "sm:nth-[2n+1]:screen-line-before sm:nth-[2n+1]:screen-line-after"
              )}
            />
          ))}
        </div>

        {/* Row 2: clipped peek with progressive blur + centered Show all pill */}
        {previewRowProjects.length > 0 && (
          <div className="relative mt-4 max-h-48 overflow-hidden sm:max-h-56">
            <div
              className="pointer-events-none grid grid-cols-1 gap-4 opacity-70 select-none sm:grid-cols-2"
              aria-hidden="true"
            >
              {previewRowProjects.map((project) => (
                <ProjectItem
                  key={project.id}
                  project={project}
                  className={cn(
                    "max-sm:screen-line-before",
                    "sm:nth-[2n+1]:screen-line-before"
                  )}
                />
              ))}
            </div>

            {/* stacked masked backdrop-blur layers for smooth progressive blur */}
            <div
              className="pointer-events-none absolute inset-0 backdrop-blur-[2px]"
              style={{
                maskImage:
                  "linear-gradient(to bottom, transparent 0%, black 35%)",
                WebkitMaskImage:
                  "linear-gradient(to bottom, transparent 0%, black 35%)",
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-0 backdrop-blur-[5px]"
              style={{
                maskImage:
                  "linear-gradient(to bottom, transparent 18%, black 65%)",
                WebkitMaskImage:
                  "linear-gradient(to bottom, transparent 18%, black 65%)",
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-0 backdrop-blur-[10px]"
              style={{
                maskImage:
                  "linear-gradient(to bottom, transparent 40%, black 90%)",
                WebkitMaskImage:
                  "linear-gradient(to bottom, transparent 40%, black 90%)",
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/25 via-background/80 to-background"
              aria-hidden="true"
            />

            <div className="absolute inset-0 z-10 flex items-center justify-center">
              <Button
                variant="default"
                onClick={() => setIsExpanded(true)}
                aria-expanded={false}
                className="rounded-full px-4 shadow-md"
              >
                Show all
                <ChevronDownIcon aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
