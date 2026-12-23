import Image from "next/image";

import { TECH_STACK } from "../../data/tech-stack";

const TECH_STACK_MAP = new Map(TECH_STACK.map((item) => [item.key, item]));

function CustomTechSvg({
  iconKey,
  className = "size-3.5 shrink-0",
}: {
  iconKey: string;
  className?: string;
}) {
  switch (iconKey) {
    case "android":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#3DDC84"
            d="M17.523 15.341a.999.999 0 1 1 0-1.998.999.999 0 0 1 0 1.998m-11.046 0a.999.999 0 1 1 0-1.998.999.999 0 0 1 0 1.998m11.405-6.02 1.997-3.46a.416.416 0 0 0-.152-.567.416.416 0 0 0-.568.152l-2.022 3.503C15.59 8.244 13.855 7.85 12 7.85s-3.59.394-5.137 1.099L4.841 5.446a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.567l1.997 3.46C2.688 11.186.343 14.658 0 18.761h24c-.343-4.103-2.688-7.575-6.118-9.44"
          />
        </svg>
      );
    case "material3":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#757575" opacity="0.22" />
          <path
            fill="#A8C7FA"
            d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2m0 2a8 8 0 0 1 7.36 4.86L12 16.22 4.64 8.86A8 8 0 0 1 12 4m-5.66 6.66L12 16.32l5.66-5.66v6.68H6.34z"
          />
        </svg>
      );
    case "appwrite":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#FD366E"
            d="M19.566 15.222H24v4.434h-4.434zm-6.153 0h4.434v4.434h-4.434zM12 4.344c-4.228 0-7.656 3.428-7.656 7.656S7.772 19.656 12 19.656v-4.434A3.222 3.222 0 1 1 15.222 12H24c0-4.228-3.428-7.656-7.656-7.656z"
          />
        </svg>
      );
    case "bubbletea":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#FF6B9D"
            d="M14.5 2h2l-1.2 4H19a1 1 0 0 1 .98 1.2l-2.1 13A2 2 0 0 1 15.9 22H8.1a2 2 0 0 1-1.98-1.8l-2.1-13A1 1 0 0 1 5 6h8.2zM6.3 8l1.75 11.5h7.9L17.7 8z"
          />
          <circle cx="9.5" cy="17" r="1.15" fill="#FF6B9D" />
          <circle cx="12.5" cy="18" r="1.15" fill="#FF6B9D" />
          <circle cx="14.5" cy="16.5" r="1.15" fill="#FF6B9D" />
        </svg>
      );
    case "ffmpeg":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#007808"
            d="M21.72 17.91v.65l-.53.52-1.88 1.94-1.08 1.07h-4.14l4.18-4.18h.01l3.44-3.44zm-7.63 0L21.72 10.28V6.14L7.23 20.63v1.46h4.14l2.72-2.72zm0-7.63L21.72 2.65V1.91h-4.14L2.28 17.21v4.14h.74l11.07-11.07zm-7.63 0L14.09 2.65V1.91H9.95L2.28 9.58v4.14h.74l3.44-3.44zm0-7.63L7.23 1.91H2.28v4.95l.74-.74z"
          />
        </svg>
      );
    case "mcp":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M3 12a9 9 0 0 1 9-9c2.5 0 4.8 1 6.4 2.6" />
          <path d="M21 12a9 9 0 0 1-9 9c-2.5 0-4.8-1-6.4-2.6" />
          <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
          <path d="M12 6v3.5M12 14.5V18" />
        </svg>
      );
    case "lsp":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="#60A5FA"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <polyline points="8 6 2 12 8 18" />
          <polyline points="16 6 22 12 16 18" />
          <line x1="14" y1="4" x2="10" y2="20" />
        </svg>
      );
    case "discord":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#5865F2"
            d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"
          />
        </svg>
      );
    default:
      return null;
  }
}

export function ProjectTechIcon({
  iconKey,
  label,
}: {
  iconKey: string;
  label: string;
}) {
  const stackItem = TECH_STACK_MAP.get(iconKey);

  if (!stackItem) {
    return <CustomTechSvg iconKey={iconKey} />;
  }

  if (stackItem.theme) {
    return (
      <>
        <Image
          src={`https://assets.jyotimoydas.in/images/tech-stack-icons/${stackItem.key}-light.svg`}
          alt={`${label} icon`}
          width={14}
          height={14}
          className="hidden size-3.5 shrink-0 [html.light_&]:block"
          unoptimized
        />
        <Image
          src={`https://assets.jyotimoydas.in/images/tech-stack-icons/${stackItem.key}-dark.svg`}
          alt={`${label} icon`}
          width={14}
          height={14}
          className="hidden size-3.5 shrink-0 [html.dark_&]:block"
          unoptimized
        />
      </>
    );
  }

  return (
    <Image
      src={`https://assets.jyotimoydas.in/images/tech-stack-icons/${stackItem.key}.svg`}
      alt={`${label} icon`}
      width={14}
      height={14}
      className="size-3.5 shrink-0"
      unoptimized
    />
  );
}
