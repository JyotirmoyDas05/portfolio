import { unstable_cache } from "next/cache";

import { USER } from "./user";

export const DISCORD_USER_ID = "746933382117851167";
const X_USERNAME = "JyotirmoyDas05";

const DEFAULT_X_BANNER_URL =
  "https://pbs.twimg.com/profile_banners/1429726746849411077/1767105826/1500x500";
const DEFAULT_X_AVATAR_URL =
  "https://pbs.twimg.com/profile_images/2006013138643345411/ytpn-r8b_400x400.jpg";
const DEFAULT_X_BIO = "Confident, Always Striving for Something New";
const DEFAULT_LINKEDIN_BANNER_URL = "/images/linkedin-banner.jpg";

export const DEFAULT_DISCORD_ACCENT_COLOR = "#7f1010";
export const DEFAULT_DISCORD_STATUS_TEXT = "chilling with life";
export const DEFAULT_DISCORD_BIO =
  "A classy pookie\nAnime Enjoyer\nAlways up for new games and genres!";

export const DEFAULT_DISCORD_AVATAR_URL =
  "https://cdn.discordapp.com/avatars/746933382117851167/ebb4f990874878f966504085cabedee7.webp?size=128";
export const DEFAULT_DISCORD_DECORATION_URL =
  "https://cdn.discordapp.com/media/v1/collectibles-shop/1197344636558114986/animated";
export const DEFAULT_DISCORD_EFFECT_LOOP_URL =
  "https://cdn.discordapp.com/assets/content/15efe55127e71cd2da88498afd97714c9b44afe4326be2113192b7aef5b35987";
export const DEFAULT_DISCORD_EFFECT_INTRO_URL =
  "https://cdn.discordapp.com/assets/content/bec17fc4cb484d1f557c66aec2f0573fb07a5bb7988e1bbec797f583e7db14c5";

export type SocialProfiles = {
  x: {
    bannerUrl: string;
    avatarUrl: string;
    bio: string;
  };
  linkedin: {
    bannerUrl: string | null;
    avatarUrl: string;
  };
  discord: {
    bannerUrl: string | null;
    avatarUrl: string;
    avatarDecorationUrl: string | null;
    profileEffectLoopUrl: string | null;
    profileEffectIntroUrl: string | null;
    accentColor: string | null;
    status: "online" | "idle" | "dnd" | "offline";
    statusText: string;
    bio: string;
  };
};

type FxTwitterResponse = {
  user?: {
    banner_url?: string;
    avatar_url?: string;
    description?: string;
  };
};

type DiscordUserResponse = {
  avatar?: string | null;
  banner?: string | null;
  banner_color?: string | null;
};

type LanyardResponse = {
  success?: boolean;
  data?: {
    discord_status?: "online" | "idle" | "dnd" | "offline";
    discord_user?: {
      avatar?: string | null;
    };
    activities?: Array<{
      type?: number;
      state?: string;
      name?: string;
    }>;
  };
};

async function fetchJsonWithTimeout<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 4000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const getSocialProfiles = unstable_cache(
  async (): Promise<SocialProfiles> => {
    const botToken = process.env.DISCORD_BOT_TOKEN;

    const [fxData, discordUser, lanyardData] = await Promise.all([
      fetchJsonWithTimeout<FxTwitterResponse>(
        `https://api.fxtwitter.com/${X_USERNAME}`,
        { headers: { "User-Agent": "Mozilla/5.0" } }
      ),
      botToken
        ? fetchJsonWithTimeout<DiscordUserResponse>(
            `https://discord.com/api/v10/users/${DISCORD_USER_ID}`,
            { headers: { Authorization: `Bot ${botToken}` } }
          )
        : Promise.resolve(null),
      fetchJsonWithTimeout<LanyardResponse>(
        `https://api.lanyard.rest/v1/users/${DISCORD_USER_ID}`
      ),
    ]);

    const xBannerRaw = fxData?.user?.banner_url;
    const xBannerUrl = xBannerRaw
      ? xBannerRaw.endsWith("/1500x500")
        ? xBannerRaw
        : `${xBannerRaw}/1500x500`
      : DEFAULT_X_BANNER_URL;

    const xAvatarRaw = fxData?.user?.avatar_url;
    const xAvatarUrl = xAvatarRaw
      ? xAvatarRaw.replace("_normal.", "_400x400.")
      : DEFAULT_X_AVATAR_URL;

    const discordBannerHash = discordUser?.banner;
    const discordBannerUrl = discordBannerHash
      ? `https://cdn.discordapp.com/banners/${DISCORD_USER_ID}/${discordBannerHash}.${discordBannerHash.startsWith("a_") ? "gif" : "png"}?size=600`
      : (process.env.DISCORD_BANNER_URL ?? null);

    const discordAvatarHash =
      discordUser?.avatar ?? lanyardData?.data?.discord_user?.avatar;
    const discordAvatarUrl = discordAvatarHash
      ? `https://cdn.discordapp.com/avatars/${DISCORD_USER_ID}/${discordAvatarHash}.${discordAvatarHash.startsWith("a_") ? "gif" : "png"}?size=128`
      : DEFAULT_DISCORD_AVATAR_URL;

    const customStatus = lanyardData?.data?.activities?.find(
      (a) => a.type === 4 && a.state
    )?.state;
    const activeApp = lanyardData?.data?.activities?.find(
      (a) => a.type !== 4 && a.name
    )?.name;

    return {
      x: {
        bannerUrl: xBannerUrl,
        avatarUrl: xAvatarUrl,
        bio: fxData?.user?.description?.trim() || DEFAULT_X_BIO,
      },
      linkedin: {
        bannerUrl:
          process.env.LINKEDIN_BANNER_URL ?? DEFAULT_LINKEDIN_BANNER_URL,
        avatarUrl: USER.avatarReal || USER.avatar,
      },
      discord: {
        bannerUrl: discordBannerUrl,
        avatarUrl: discordAvatarUrl,
        avatarDecorationUrl: DEFAULT_DISCORD_DECORATION_URL,
        profileEffectLoopUrl: DEFAULT_DISCORD_EFFECT_LOOP_URL,
        profileEffectIntroUrl: DEFAULT_DISCORD_EFFECT_INTRO_URL,
        accentColor: discordUser?.banner_color ?? DEFAULT_DISCORD_ACCENT_COLOR,
        status: lanyardData?.data?.discord_status ?? "online",
        statusText:
          customStatus ||
          (activeApp ? `Active in ${activeApp}` : DEFAULT_DISCORD_STATUS_TEXT),
        bio: DEFAULT_DISCORD_BIO,
      },
    };
  },
  ["social-profiles"],
  { revalidate: 3600 }
);
