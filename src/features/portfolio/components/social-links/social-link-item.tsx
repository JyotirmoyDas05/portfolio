import { ArrowUpRightIcon } from "lucide-react";
import Image from "next/image";
import type React from "react";

import type { SocialLink } from "@/features/portfolio/types/social-links";
import { cn } from "@/lib/utils";

export function SocialLinkItem({
  icon,
  iconClassName,
  title,
  description,
  href,
  index = 0,
  linkRef,
  onPointerEnter,
}: SocialLink & {
  index?: number;
  linkRef?: React.Ref<HTMLAnchorElement>;
  onPointerEnter?: React.PointerEventHandler<HTMLAnchorElement>;
}) {
  const traceDelay = `${210 + Math.floor(index / 2) * 40}ms`;

  return (
    <a
      ref={linkRef}
      className={cn(
        "entry-trace group/link flex cursor-pointer items-center gap-4 p-4 pr-2 transition-[background-color] ease-out hover:bg-accent2",
        "max-sm:screen-line-before max-sm:screen-line-after",
        "sm:nth-[2n+1]:screen-line-before sm:nth-[2n+1]:screen-line-after"
      )}
      style={{ "--trace-delay": traceDelay } as React.CSSProperties}
      href={href}
      target="_blank"
      rel="noopener"
      onPointerEnter={onPointerEnter}
    >
      <div
        className="entry-stage-item relative flex size-12 shrink-0 items-center justify-center"
        style={{ "--item-delay": `${index * 20}ms` } as React.CSSProperties}
      >
        <Image
          className={cn(
            "rounded-xl select-none corner-squircle supports-corner-shape:rounded-[50%]",
            iconClassName
          )}
          src={icon}
          alt={title}
          width={48}
          height={48}
          quality={100}
          loading="eager"
          fetchPriority="high"
          unoptimized
        />
        <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-black/10 corner-squircle ring-inset dark:ring-white/15 supports-corner-shape:rounded-[50%]" />
      </div>

      <div
        className="entry-stage-item flex-1"
        style={
          { "--item-delay": `${index * 20 + 25}ms` } as React.CSSProperties
        }
      >
        <h3 className="flex items-center font-medium underline-offset-4 group-hover/link:underline">
          {title}
        </h3>

        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>

      <ArrowUpRightIcon
        className="entry-stage-item size-4 text-muted-foreground"
        style={
          { "--item-delay": `${index * 20 + 45}ms` } as React.CSSProperties
        }
      />
    </a>
  );
}
