"use client";

import { Code2Icon, MusicIcon, ShieldCheckIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import Image from "next/image";
import { Suspense, use, useEffect, useMemo, useState } from "react";

import type { Activity } from "@/components/ui-lib/contribution-graph";
import { VerifiedIcon } from "@/features/portfolio/components/verified-icon";
import {
  DEFAULT_DISCORD_ACCENT_COLOR,
  DEFAULT_DISCORD_AVATAR_URL,
  DEFAULT_DISCORD_BIO,
  DEFAULT_DISCORD_DECORATION_URL,
  DEFAULT_DISCORD_EFFECT_INTRO_URL,
  DEFAULT_DISCORD_EFFECT_LOOP_URL,
  DEFAULT_DISCORD_STATUS_TEXT,
  DISCORD_USER_ID,
  type SocialProfiles,
} from "@/features/portfolio/data/social-profiles";
import { USER } from "@/features/portfolio/data/user";
import type { SocialLink } from "@/features/portfolio/types/social-links";
import { cn } from "@/lib/utils";

import {
  formatElapsedTime,
  type LanyardActivity,
  type LanyardPresenceData,
  type LanyardSpotify,
  resolveDiscordActivityAsset,
} from "./use-discord-presence";

export type SocialPlatform = "x" | "github" | "linkedin" | "discord";

export function getSocialPlatform(href: string): SocialPlatform {
  if (href.includes("github.com")) return "github";
  if (href.includes("linkedin.com")) return "linkedin";
  if (href.includes("discord.com")) return "discord";
  return "x";
}

const CONTRIBUTION_LEVELS = [
  "bg-foreground/10",
  "bg-green-600/25 dark:bg-green-400/20",
  "bg-green-600/45 dark:bg-green-400/40",
  "bg-green-600/70 dark:bg-green-400/65",
  "bg-green-600/95 dark:bg-green-400/90",
] as const;

const DISCORD_STATUS_CLASSES = {
  online: "bg-emerald-500",
  idle: "bg-amber-400",
  dnd: "bg-rose-500",
  offline: "bg-zinc-400",
} as const;

// Measured from the APNG fcTL chunks (64 frames, numPlays: 1)
const DISCORD_INTRO_DURATION_MS = 7700;

const apngBlobCache = new Map<string, Promise<Blob | null>>();

function loadApngBlob(url: string): Promise<Blob | null> {
  const existing = apngBlobCache.get(url);
  if (existing) return existing;

  const promise = fetch(url)
    .then((res) => (res.ok ? res.blob() : null))
    .catch(() => null);
  apngBlobCache.set(url, promise);
  return promise;
}

const FALLBACK_PROFILES: SocialProfiles = {
  x: {
    bannerUrl:
      "https://pbs.twimg.com/profile_banners/1429726746849411077/1767105826/1500x500",
    avatarUrl:
      "https://pbs.twimg.com/profile_images/2006013138643345411/ytpn-r8b_400x400.jpg",
    bio: "Confident, Always Striving for Something New",
  },
  linkedin: {
    bannerUrl: "/images/linkedin-banner.jpg",
    avatarUrl: USER.avatarReal || USER.avatar,
  },
  discord: {
    bannerUrl: null,
    avatarUrl: DEFAULT_DISCORD_AVATAR_URL,
    avatarDecorationUrl: DEFAULT_DISCORD_DECORATION_URL,
    profileEffectLoopUrl: DEFAULT_DISCORD_EFFECT_LOOP_URL,
    profileEffectIntroUrl: DEFAULT_DISCORD_EFFECT_INTRO_URL,
    accentColor: DEFAULT_DISCORD_ACCENT_COLOR,
    status: "online",
    statusText: DEFAULT_DISCORD_STATUS_TEXT,
    bio: DEFAULT_DISCORD_BIO,
  },
};

type ContributionCell = {
  id: string;
  level: number;
};

function toContributionCells(activities: Activity[]) {
  if (activities.length === 0) {
    return { cells: [] as ContributionCell[], weekCount: 0 };
  }

  const firstDate = new Date(`${activities[0].date}T00:00:00Z`);
  const leadingEmpty = Number.isNaN(firstDate.getTime())
    ? 0
    : firstDate.getUTCDay();

  const cells: ContributionCell[] = [];
  for (let i = 0; i < leadingEmpty; i += 1) {
    cells.push({ id: `lead-${i}`, level: -1 });
  }

  for (const day of activities) {
    cells.push({
      id: day.date,
      level: Math.min(4, Math.max(0, day.level)),
    });
  }

  const remainder = cells.length % 7;
  if (remainder !== 0) {
    for (let i = 0; i < 7 - remainder; i += 1) {
      cells.push({ id: `trail-${i}`, level: -1 });
    }
  }

  return {
    cells,
    weekCount: Math.ceil(cells.length / 7),
  };
}

function PreviewAvatar({
  src = USER.avatar,
  className,
}: {
  src?: string;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt=""
      width={56}
      height={56}
      loading="eager"
      unoptimized
      className={cn(
        "size-full rounded-full object-cover select-none",
        className
      )}
    />
  );
}

function GitHubContributionPreview({
  contributions,
}: {
  contributions: Promise<Activity[]>;
}) {
  const activities = use(contributions);

  const { cells, weekCount, totalCount, year } = useMemo(() => {
    const total = activities.reduce((sum, day) => sum + day.count, 0);
    const grid = toContributionCells(activities);
    const latestDate = activities.reduce(
      (latest, day) => (day.date > latest ? day.date : latest),
      activities[0]?.date ?? ""
    );
    const resolvedYear = latestDate
      ? Number(latestDate.slice(0, 4))
      : new Date().getFullYear();

    return {
      cells: grid.cells,
      weekCount: grid.weekCount,
      totalCount: total,
      year: resolvedYear,
    };
  }, [activities]);

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center gap-3">
        <div className="relative size-10 shrink-0">
          <PreviewAvatar />
          <div className="absolute -right-1 -bottom-1 flex size-4.5 items-center justify-center rounded-full bg-popover text-muted-foreground shadow-sm ring-1 ring-border">
            <Code2Icon className="size-2.5" />
          </div>
        </div>

        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-foreground">
            {USER.username}
          </span>
          <p className="text-xs text-muted-foreground">
            {activities.length > 0
              ? `${totalCount.toLocaleString("en")} contributions in ${year}`
              : "Open source & personal projects"}
          </p>
        </div>
      </div>

      {weekCount > 0 ? (
        <div
          className="grid w-[min(20.5rem,calc(100vw-4rem))] grid-flow-col grid-rows-7 gap-[1.5px]"
          style={{
            gridTemplateColumns: `repeat(${weekCount}, minmax(0, 1fr))`,
          }}
        >
          {cells.map((cell) => (
            <div
              key={cell.id}
              className={cn(
                "aspect-square w-full rounded-[1.5px]",
                cell.level >= 0
                  ? CONTRIBUTION_LEVELS[cell.level]
                  : "bg-transparent"
              )}
            />
          ))}
        </div>
      ) : (
        <div className="h-11 w-[min(20.5rem,calc(100vw-4rem))] rounded-md bg-foreground/4 ring-1 ring-foreground/8" />
      )}
    </div>
  );
}

function GitHubPreviewFallback() {
  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center gap-3">
        <div className="size-10 shrink-0 rounded-full bg-foreground/10" />
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-foreground">
            {USER.username}
          </span>
          <p className="text-xs text-muted-foreground">Loading activity...</p>
        </div>
      </div>
      <div className="h-11 w-[min(20.5rem,calc(100vw-4rem))] rounded-md bg-foreground/5" />
    </div>
  );
}

function XPreviewCard({
  link,
  profile,
}: {
  link: SocialLink;
  profile: SocialProfiles["x"];
}) {
  return (
    <div className="w-72">
      <div className="h-24 w-72 overflow-hidden bg-zinc-900">
        <Image
          src={profile.bannerUrl}
          alt=""
          width={288}
          height={96}
          loading="eager"
          unoptimized
          className="h-24 w-72 object-cover select-none"
        />
      </div>

      <div className="relative -mt-7 ml-3 size-14 rounded-full bg-popover p-0.5 ring-1 ring-border/60">
        <PreviewAvatar src={profile.avatarUrl} />
      </div>

      <div className="flex flex-col px-3 pt-1.5 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-sm font-medium text-foreground">
            <span>{link.description ?? `@${USER.username}`}</span>
            <VerifiedIcon className="size-3.5 shrink-0 text-[#1d9bf0]" />
          </div>

          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background transition-opacity hover:opacity-85"
          >
            Follow
          </a>
        </div>

        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
          {profile.bio}
        </p>
      </div>
    </div>
  );
}

function LinkedInPreviewCard({
  link,
  profile,
}: {
  link: SocialLink;
  profile: SocialProfiles["linkedin"];
}) {
  return (
    <div className="w-72">
      {profile.bannerUrl ? (
        <div className="h-16 w-72 overflow-hidden bg-[#0a66c2]">
          <Image
            src={profile.bannerUrl}
            alt=""
            width={288}
            height={64}
            loading="eager"
            unoptimized
            className="h-16 w-72 object-cover select-none"
          />
        </div>
      ) : (
        <div
          className="h-16 w-72"
          style={{
            backgroundImage: [
              "radial-gradient(circle at 120% 200%, #0000000a 0%, #0000000a 50%, #c5c5c50a 50%, #c5c5c50a 100%)",
              "radial-gradient(circle at 130% -10%, #4040400a 0%, #4040400a 50%, #ffffff0a 50%, #ffffff0a 100%)",
              "linear-gradient(to right, #0a66c2, #0a66c280)",
            ].join(", "),
          }}
        />
      )}

      <div className="relative -mt-7 ml-3 size-14 rounded-full bg-popover p-0.5 ring-1 ring-border/60">
        <PreviewAvatar src={profile.avatarUrl} />
      </div>

      <div className="flex flex-col gap-1 px-3 pt-1.5 pb-3">
        <div className="flex items-center gap-1 text-sm font-medium text-foreground">
          <span>{USER.displayName}</span>
          <ShieldCheckIcon className="size-3.5 text-muted-foreground" />
        </div>

        <div className="mt-0.5 flex items-end justify-between gap-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {USER.jobTitle}
            <br />
            {USER.address}
          </p>

          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="h-fit shrink-0 rounded-full bg-[#0A66C2] px-3 py-1 text-xs font-medium text-white transition-[filter] hover:brightness-115 dark:bg-[#71B7FB] dark:text-zinc-950"
          >
            Connect
          </a>
        </div>
      </div>
    </div>
  );
}

function DiscordSpotifyCard({ spotify }: { spotify: LanyardSpotify }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!spotify.timestamps) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [spotify.timestamps]);

  const progress = spotify.timestamps
    ? Math.min(
        100,
        Math.max(
          0,
          ((nowMs - spotify.timestamps.start) /
            Math.max(1, spotify.timestamps.end - spotify.timestamps.start)) *
            100
        )
      )
    : 0;

  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-foreground/4 p-2 ring-1 ring-foreground/8 dark:bg-white/5 dark:ring-white/10">
      <div className="flex items-center gap-2.5">
        {spotify.album_art_url ? (
          <Image
            src={spotify.album_art_url}
            alt=""
            width={36}
            height={36}
            unoptimized
            className="size-9 shrink-0 rounded-md object-cover select-none"
          />
        ) : (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-500">
            <MusicIcon className="size-4" />
          </div>
        )}

        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[10px] font-medium tracking-wide text-emerald-500 uppercase">
            Listening to Spotify
          </span>
          <span className="truncate text-xs font-medium text-foreground">
            {spotify.song}
          </span>
          <span className="truncate text-[11px] text-muted-foreground">
            by {spotify.artist}
          </span>
        </div>
      </div>

      {spotify.timestamps && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-foreground/10">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-1000 linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}

function DiscordRichActivityCard({ activity }: { activity: LanyardActivity }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const startMs = activity.timestamps?.start;

  useEffect(() => {
    if (!startMs) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startMs]);

  const largeImageUrl = resolveDiscordActivityAsset(
    activity.assets?.large_image,
    activity.application_id
  );
  const smallImageUrl = resolveDiscordActivityAsset(
    activity.assets?.small_image,
    activity.application_id
  );

  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-foreground/4 p-2 ring-1 ring-foreground/8 dark:bg-white/5 dark:ring-white/10">
      <div className="relative size-9 shrink-0">
        {largeImageUrl ? (
          <Image
            src={largeImageUrl}
            alt=""
            width={36}
            height={36}
            unoptimized
            className="size-9 rounded-md object-cover select-none"
          />
        ) : (
          <div className="flex size-9 items-center justify-center rounded-md bg-[#5865F2]/20 text-[#5865F2]">
            <Code2Icon className="size-4" />
          </div>
        )}

        {smallImageUrl && (
          <Image
            src={smallImageUrl}
            alt=""
            width={16}
            height={16}
            unoptimized
            className="absolute -right-1 -bottom-1 size-4 rounded-full bg-popover object-cover ring-1 ring-popover select-none"
          />
        )}
      </div>

      <div className="flex min-w-0 flex-col">
        <span className="truncate text-xs font-medium text-foreground">
          {activity.name}
        </span>
        {activity.details && (
          <span className="truncate text-[11px] text-muted-foreground">
            {activity.details}
          </span>
        )}
        <span className="truncate text-[11px] text-muted-foreground">
          {[
            activity.state,
            startMs ? `${formatElapsedTime(startMs, nowMs)} elapsed` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "Active now"}
        </span>
      </div>
    </div>
  );
}

function DiscordProfileEffects({
  introUrl,
  loopUrl,
}: {
  introUrl: string | null;
  loopUrl: string | null;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [introBlobUrl, setIntroBlobUrl] = useState<string | null>(null);
  const [introFinished, setIntroFinished] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion || !introUrl) return;

    let cancelled = false;
    let objectUrl: string | null = null;
    let finishTimer: ReturnType<typeof setTimeout> | null = null;

    loadApngBlob(introUrl).then((blob) => {
      if (cancelled || !blob) return;
      // Fresh object URL restarts single-play APNG from frame 0 without re-downloading
      objectUrl = URL.createObjectURL(blob);
      setIntroBlobUrl(objectUrl);
      setIntroFinished(false);

      finishTimer = setTimeout(() => {
        if (!cancelled) setIntroFinished(true);
      }, DISCORD_INTRO_DURATION_MS);
    });

    return () => {
      cancelled = true;
      if (finishTimer) clearTimeout(finishTimer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [introUrl, prefersReducedMotion]);

  if (prefersReducedMotion || (!introUrl && !loopUrl)) {
    return null;
  }

  const showIntro = Boolean(introBlobUrl) && !introFinished;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    >
      {loopUrl && (
        <Image
          src={loopUrl}
          alt=""
          width={304}
          height={188}
          loading="eager"
          unoptimized
          className={cn(
            "absolute inset-0 size-full object-cover object-top transition-opacity duration-300 select-none",
            showIntro ? "opacity-0" : "opacity-100"
          )}
        />
      )}

      {introBlobUrl && (
        // biome-ignore lint/performance/noImgElement: blob URL restarts single-play APNG cleanly
        <img
          src={introBlobUrl}
          alt=""
          className={cn(
            "absolute inset-0 size-full object-cover object-top transition-opacity duration-300 select-none",
            introFinished ? "opacity-0" : "opacity-100"
          )}
        />
      )}
    </div>
  );
}

function DiscordPreviewCard({
  link,
  profile,
  livePresence,
}: {
  link: SocialLink;
  profile: SocialProfiles["discord"];
  livePresence: LanyardPresenceData | null;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const status = livePresence?.discord_status ?? profile.status;
  const statusClass =
    DISCORD_STATUS_CLASSES[status] ?? DISCORD_STATUS_CLASSES.online;

  const liveAvatarHash = livePresence?.discord_user?.avatar;
  const avatarUrl = liveAvatarHash
    ? `https://cdn.discordapp.com/avatars/${DISCORD_USER_ID}/${liveAvatarHash}.${liveAvatarHash.startsWith("a_") ? "gif" : "png"}?size=128`
    : profile.avatarUrl;

  const displayName =
    livePresence?.discord_user?.global_name ?? link.description ?? "Badrez_OP";
  const username = livePresence?.discord_user?.username ?? "beluwuga9261";
  const guildTag = livePresence?.discord_user?.primary_guild;
  const guildBadgeUrl =
    guildTag?.identity_guild_id && guildTag?.badge
      ? `https://cdn.discordapp.com/clan-badges/${guildTag.identity_guild_id}/${guildTag.badge}.png?size=32`
      : null;

  const customStatus = livePresence?.activities?.find(
    (a) => a.type === 4 && a.state
  )?.state;
  const richActivity = livePresence?.activities?.find(
    (a) => a.type !== 4 && a.name && a.id !== "spotify:1"
  );
  const statusText = customStatus ?? profile.statusText;

  return (
    <div className="relative w-76 overflow-hidden">
      {profile.bannerUrl ? (
        <div className="h-18 w-76 overflow-hidden bg-[#5865F2]">
          <Image
            src={profile.bannerUrl}
            alt=""
            width={304}
            height={72}
            loading="eager"
            unoptimized
            className="h-18 w-76 object-cover select-none"
          />
        </div>
      ) : (
        <div
          className="h-18 w-76"
          style={
            profile.accentColor
              ? { backgroundColor: profile.accentColor }
              : {
                  backgroundImage: [
                    "radial-gradient(circle at 85% 15%, rgba(255,255,255,0.22) 0%, transparent 55%)",
                    "linear-gradient(135deg, #5865f2 0%, #4752c4 60%, #3b42a8 100%)",
                  ].join(", "),
                }
          }
        />
      )}

      <div className="relative -mt-7 ml-3 size-14">
        <div className="size-full rounded-full bg-popover p-0.5 ring-1 ring-border/60">
          <PreviewAvatar src={avatarUrl} />
        </div>

        {!prefersReducedMotion && profile.avatarDecorationUrl && (
          <Image
            src={profile.avatarDecorationUrl}
            alt=""
            width={68}
            height={68}
            loading="eager"
            unoptimized
            className="pointer-events-none absolute top-1/2 left-1/2 z-10 size-[122%] max-w-none -translate-1/2 select-none"
          />
        )}

        <span
          aria-hidden="true"
          className={cn(
            "absolute right-0 bottom-0 z-20 size-3.5 rounded-full ring-2 ring-popover",
            statusClass
          )}
        />
      </div>

      <div className="relative z-20 flex flex-col gap-2 px-3 pt-1.5 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium text-foreground">
              {displayName}
            </span>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="truncate">{username} · He/Him</span>
              {guildTag?.tag && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-foreground/8 px-1.5 py-0.5 text-[10px] font-medium text-foreground/80 ring-1 ring-foreground/10 dark:bg-white/10">
                  {guildBadgeUrl && (
                    <Image
                      src={guildBadgeUrl}
                      alt=""
                      width={12}
                      height={12}
                      unoptimized
                      className="size-3 rounded-xs select-none"
                    />
                  )}
                  {guildTag.tag}
                </span>
              )}
            </div>
          </div>

          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 h-fit shrink-0 rounded-full bg-[#5865F2] px-3 py-1 text-xs font-medium text-white transition-[filter] hover:brightness-115"
          >
            Message
          </a>
        </div>

        <p className="text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
          {profile.bio}
        </p>

        {livePresence?.listening_to_spotify && livePresence.spotify ? (
          <DiscordSpotifyCard spotify={livePresence.spotify} />
        ) : richActivity ? (
          <DiscordRichActivityCard activity={richActivity} />
        ) : (
          <div className="flex items-center gap-2 rounded-lg bg-foreground/4 px-2.5 py-1.5 text-xs text-muted-foreground ring-1 ring-foreground/8 dark:bg-white/5 dark:ring-white/10">
            <span
              className={cn("size-1.5 shrink-0 rounded-full", statusClass)}
            />
            <span className="truncate">{statusText}</span>
          </div>
        )}
      </div>

      <DiscordProfileEffects
        introUrl={profile.profileEffectIntroUrl}
        loopUrl={profile.profileEffectLoopUrl}
      />
    </div>
  );
}

function ResolvedSocialCard({
  link,
  platform,
  profiles,
  discordPresence,
}: {
  link: SocialLink;
  platform: Exclude<SocialPlatform, "github">;
  profiles: Promise<SocialProfiles>;
  discordPresence: LanyardPresenceData | null;
}) {
  const resolved = use(profiles);

  switch (platform) {
    case "linkedin":
      return <LinkedInPreviewCard link={link} profile={resolved.linkedin} />;
    case "discord":
      return (
        <DiscordPreviewCard
          link={link}
          profile={resolved.discord}
          livePresence={discordPresence}
        />
      );
    case "x":
      return <XPreviewCard link={link} profile={resolved.x} />;
  }
}

function FallbackSocialCard({
  link,
  platform,
  discordPresence,
}: {
  link: SocialLink;
  platform: Exclude<SocialPlatform, "github">;
  discordPresence: LanyardPresenceData | null;
}) {
  switch (platform) {
    case "linkedin":
      return (
        <LinkedInPreviewCard link={link} profile={FALLBACK_PROFILES.linkedin} />
      );
    case "discord":
      return (
        <DiscordPreviewCard
          link={link}
          profile={FALLBACK_PROFILES.discord}
          livePresence={discordPresence}
        />
      );
    case "x":
      return <XPreviewCard link={link} profile={FALLBACK_PROFILES.x} />;
  }
}

export function SocialHoverCardContent({
  link,
  contributions,
  profiles,
  discordPresence = null,
}: {
  link: SocialLink;
  contributions: Promise<Activity[]>;
  profiles: Promise<SocialProfiles>;
  discordPresence?: LanyardPresenceData | null;
}) {
  const platform = getSocialPlatform(link.href);

  if (platform === "github") {
    return (
      <Suspense fallback={<GitHubPreviewFallback />}>
        <GitHubContributionPreview contributions={contributions} />
      </Suspense>
    );
  }

  return (
    <Suspense
      fallback={
        <FallbackSocialCard
          link={link}
          platform={platform}
          discordPresence={discordPresence}
        />
      }
    >
      <ResolvedSocialCard
        link={link}
        platform={platform}
        profiles={profiles}
        discordPresence={discordPresence}
      />
    </Suspense>
  );
}
