import { ArrowUpRightIcon } from "lucide-react";
import Image from "next/image";

import { Icons } from "@/components/icons";
import { UTM_PARAMS } from "@/config/site";
import { cn } from "@/lib/utils";
import { addQueryParams } from "@/utils/url";

import type { Project } from "../../types/projects";
import { ProjectTechIcon } from "./project-tech-icon";

export function ProjectItem({
  className,
  project,
}: {
  className?: string;
  project: Project;
}) {
  const primaryUrl = project.liveUrl ?? project.repoUrl;

  return (
    <article className={cn("flex flex-col gap-2 p-2", className)}>
      <a
        href={addQueryParams(primaryUrl, UTM_PARAMS)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${project.title}`}
        className="group/project-img relative block overflow-hidden rounded-xl bg-muted/30 select-none"
      >
        <Image
          src={project.image}
          alt={project.title}
          width={1600}
          height={1000}
          quality={100}
          unoptimized
          className="aspect-16/10 w-full object-cover transition-transform duration-300 ease-out will-change-transform group-hover/project-img:scale-[1.04]"
        />

        <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-black/10 ring-inset dark:ring-white/10" />
      </a>

      <div className="flex flex-1 flex-col gap-2 p-2">
        <div className="flex items-center justify-between gap-2">
          <a
            href={addQueryParams(primaryUrl, UTM_PARAMS)}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-base leading-snug font-medium underline-offset-4 hover:underline"
          >
            {project.title}
          </a>

          <div className="flex shrink-0 items-center gap-1.5">
            {project.liveUrl && (
              <a
                href={addQueryParams(project.liveUrl, UTM_PARAMS)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-edge bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <span>Live</span>
                <ArrowUpRightIcon className="size-3" aria-hidden="true" />
              </a>
            )}

            <a
              href={addQueryParams(project.repoUrl, UTM_PARAMS)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-edge bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Icons.github className="size-3" aria-hidden="true" />
              <span>Code</span>
            </a>
          </div>
        </div>

        <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {project.description}
        </p>

        {project.techStack.length > 0 && (
          <ul className="mt-auto flex flex-wrap gap-1.5 pt-1">
            {project.techStack.map((tech) => (
              <li
                key={tech.label}
                className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-zinc-50 px-2 py-0.5 font-mono text-xs text-muted-foreground dark:bg-zinc-900/80"
              >
                <ProjectTechIcon iconKey={tech.iconKey} label={tech.label} />
                <span>{tech.label}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
