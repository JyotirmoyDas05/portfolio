import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function GridItem({
  title,
  href,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  title?: string;
  href?: string;
}) {
  return (
    <div
      className={cn(
        "group/cell relative flex items-center justify-center rounded-lg border border-edge bg-background p-4 transition-[border-color] hover:border-border",
        className
      )}
      {...props}
    >
      {children}

      {href && title && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href={href}
              aria-label={`View ${title} docs`}
              className="absolute top-2 right-2 z-20 flex size-6 items-center justify-center rounded-md border border-edge bg-background/80 text-muted-foreground backdrop-blur-sm transition-[opacity,color,border-color] hover:border-border hover:text-foreground focus-visible:opacity-100 sm:opacity-0 sm:group-hover/cell:opacity-100"
            >
              <ArrowUpRightIcon className="size-3.5" />
            </Link>
          </TooltipTrigger>
          <TooltipContent side="left">
            <p>{title}</p>
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
