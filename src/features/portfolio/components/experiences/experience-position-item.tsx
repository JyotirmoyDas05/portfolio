import { InfinityIcon } from "lucide-react";

import { Markdown } from "@/components/markdown";
import {
  CollapsibleChevronsIcon,
  CollapsibleContent,
  CollapsibleTrigger,
  CollapsibleWithContext,
} from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import { Tag } from "@/components/ui/tag";
import { ProseMono } from "@/components/ui/typography";
import { cn } from "@/lib/utils";

import type { ExperiencePosition } from "../../types/experiences";
import { ExperienceIcon } from "./experience-position-icon";

function parseMonthYear(value: string): { year: number; month: number } | null {
  const parts = value.split(".");
  if (parts.length === 2) {
    const month = Number.parseInt(parts[0], 10);
    const year = Number.parseInt(parts[1], 10);
    if (!Number.isNaN(month) && !Number.isNaN(year)) {
      return { year, month };
    }
  }
  if (parts.length === 1) {
    const year = Number.parseInt(parts[0], 10);
    if (!Number.isNaN(year)) {
      return { year, month: 1 };
    }
  }
  return null;
}

function formatDuration(start: string, end?: string): string | null {
  const startDate = parseMonthYear(start);
  if (!startDate) return null;

  const now = new Date();
  const endDate = end
    ? parseMonthYear(end)
    : { year: now.getFullYear(), month: now.getMonth() + 1 };
  if (!endDate) return null;

  // skip future end dates (e.g. expected graduation)
  if (
    end &&
    (endDate.year > now.getFullYear() ||
      (endDate.year === now.getFullYear() &&
        endDate.month > now.getMonth() + 1))
  ) {
    return null;
  }

  const totalMonths =
    (endDate.year - startDate.year) * 12 +
    (endDate.month - startDate.month) +
    1;
  if (totalMonths <= 0) return null;

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  if (years > 0 && months > 0) return `${years}y ${months}m`;
  if (years > 0) return `${years}y`;
  return `${months}m`;
}

export function ExperiencePositionItem({
  position,
}: {
  position: ExperiencePosition;
}) {
  const { start, end } = position.employmentPeriod;
  const isOngoing = !end;
  const duration = formatDuration(start, end);
  const hasDescription = Boolean(position.description?.trim());

  const headerContent = (
    <>
      <div className="relative z-1 mb-1 flex items-center gap-3">
        <div
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-lg",
            "bg-muted text-muted-foreground",
            "border border-muted-foreground/15 ring-1 ring-edge ring-offset-1 ring-offset-background"
          )}
          aria-hidden
        >
          <ExperienceIcon className="size-4" icon={position.icon} />
        </div>

        <h4 className="flex-1 font-medium text-balance">{position.title}</h4>

        {hasDescription && (
          <div
            className="shrink-0 text-muted-foreground [&_svg]:size-4"
            aria-hidden
          >
            <CollapsibleChevronsIcon />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-9 text-sm text-muted-foreground">
        {position.employmentType && (
          <>
            <dl>
              <dt className="sr-only">Employment Type</dt>
              <dd>{position.employmentType}</dd>
            </dl>

            <Separator
              className="data-[orientation=vertical]:h-3.5"
              orientation="vertical"
            />
          </>
        )}

        <dl>
          <dt className="sr-only">Employment Period</dt>
          <dd className="flex items-center gap-0.5">
            <span>{start}</span>
            <span className="font-mono">—</span>
            {isOngoing ? (
              <>
                <InfinityIcon
                  className="size-4.5 translate-y-[0.5px]"
                  aria-hidden
                />
                <span className="sr-only">Present</span>
              </>
            ) : (
              <span>{end}</span>
            )}
          </dd>
        </dl>

        {duration && (
          <>
            <Separator
              className="data-[orientation=vertical]:h-3.5"
              orientation="vertical"
            />
            <dl>
              <dt className="sr-only">Duration</dt>
              <dd>{duration}</dd>
            </dl>
          </>
        )}
      </div>
    </>
  );

  const skillsList = Array.isArray(position.skills) &&
    position.skills.length > 0 && (
      <ul className="flex flex-wrap gap-1.5 pt-2 pl-9">
        {position.skills.map((skill) => (
          <li key={skill} className="flex">
            <Tag>{skill}</Tag>
          </li>
        ))}
      </ul>
    );

  if (!hasDescription) {
    return (
      <div className="relative last:before:absolute last:before:h-full last:before:w-4 last:before:bg-background">
        {headerContent}
        {skillsList}
      </div>
    );
  }

  return (
    <CollapsibleWithContext defaultOpen={position.isExpanded} asChild>
      <div className="relative last:before:absolute last:before:h-full last:before:w-4 last:before:bg-background">
        <CollapsibleTrigger
          className={cn(
            "block w-full text-left",
            "relative before:absolute before:-top-1 before:-right-1 before:-bottom-1.5 before:left-7 before:-z-1 before:rounded-lg before:transition-[background-color] before:ease-out hover:before:bg-accent2"
          )}
        >
          {headerContent}
        </CollapsibleTrigger>

        <CollapsibleContent className="overflow-hidden duration-300 data-[state=closed]:animate-collapsible-fade-up data-[state=open]:animate-collapsible-fade-down">
          {position.description && (
            <ProseMono className="pt-2 pl-9">
              <Markdown>{position.description}</Markdown>
            </ProseMono>
          )}
        </CollapsibleContent>

        {skillsList}
      </div>
    </CollapsibleWithContext>
  );
}
