import { LayoutGridIcon, ListIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function ComponentsViewToggle({
  active,
  count,
}: {
  active: "showcase" | "list";
  count?: number;
}) {
  return (
    <div className="screen-line-after flex items-center gap-1 p-1.5 pl-4">
      {typeof count === "number" ? (
        <h2 className="flex-1 text-sm/none font-medium tracking-wider text-muted-foreground">
          {count} components
        </h2>
      ) : (
        <div className="flex-1" />
      )}

      <Tooltip>
        <TooltipTrigger asChild>
          {active === "list" ? (
            <Button
              className="size-7"
              variant="outline"
              size="icon-sm"
              aria-label="List"
              aria-current="page"
            >
              <ListIcon className="size-4" />
            </Button>
          ) : (
            <Button
              className="size-7 border-none text-muted-foreground"
              variant="ghost"
              size="icon-sm"
              asChild
            >
              <Link href="/components/list" aria-label="List">
                <ListIcon className="size-4" />
              </Link>
            </Button>
          )}
        </TooltipTrigger>
        <TooltipContent>
          <p>List</p>
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          {active === "showcase" ? (
            <Button
              className="size-7"
              variant="outline"
              size="icon-sm"
              aria-label="Showcase"
              aria-current="page"
            >
              <LayoutGridIcon className="size-4" />
            </Button>
          ) : (
            <Button
              className="size-7 border-none text-muted-foreground"
              variant="ghost"
              size="icon-sm"
              asChild
            >
              <Link href="/components" aria-label="Showcase">
                <LayoutGridIcon className="size-4" />
              </Link>
            </Button>
          )}
        </TooltipTrigger>
        <TooltipContent>
          <p>Showcase</p>
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
