"use client";

import { useEffect, useState } from "react";

import { DISCORD_USER_ID } from "@/features/portfolio/data/social-profiles";

export type DiscordStatus = "online" | "idle" | "dnd" | "offline";

export type LanyardActivity = {
  id?: string;
  name?: string;
  type?: number;
  state?: string | null;
  details?: string | null;
  application_id?: string;
  timestamps?: {
    start?: number;
    end?: number;
  };
  assets?: {
    large_image?: string;
    large_text?: string;
    small_image?: string;
    small_text?: string;
  };
};

export type LanyardSpotify = {
  song: string;
  artist: string;
  album: string;
  album_art_url: string | null;
  timestamps?: {
    start: number;
    end: number;
  };
};

export type LanyardPresenceData = {
  discord_status: DiscordStatus;
  discord_user: {
    id: string;
    username: string;
    global_name: string | null;
    avatar: string | null;
    primary_guild?: {
      tag?: string | null;
      badge?: string | null;
      identity_guild_id?: string | null;
    } | null;
  };
  activities: LanyardActivity[];
  listening_to_spotify: boolean;
  spotify: LanyardSpotify | null;
};

type LanyardSocketFrame = {
  op: number;
  t?: string;
  d?: {
    heartbeat_interval?: number;
  } & Partial<LanyardPresenceData>;
};

export function resolveDiscordActivityAsset(
  image: string | undefined,
  applicationId: string | undefined
): string | null {
  if (!image) return null;
  if (image.startsWith("mp:external/")) {
    return `https://media.discordapp.net/${image.slice(3)}`;
  }
  if (image.startsWith("spotify:")) {
    return `https://i.scdn.co/image/${image.slice(8)}`;
  }
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return image;
  }
  if (applicationId) {
    return `https://cdn.discordapp.com/app-assets/${applicationId}/${image}.png`;
  }
  return null;
}

export function formatElapsedTime(startMs: number, nowMs: number): string {
  const totalSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
}

export function useDiscordPresence(): LanyardPresenceData | null {
  const [presence, setPresence] = useState<LanyardPresenceData | null>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !window.matchMedia("(min-width: 640px)").matches
    ) {
      return;
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const controller = new AbortController();
    fetch(`https://api.lanyard.rest/v1/users/${DISCORD_USER_ID}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          success?: boolean;
          data?: LanyardPresenceData;
        };
      })
      .then((json) => {
        if (!disposed && json?.success && json.data) {
          setPresence(json.data);
        }
      })
      .catch(() => {});

    const clearHeartbeat = () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;

      ws = new WebSocket("wss://api.lanyard.rest/socket");

      ws.onmessage = (event) => {
        if (disposed) return;
        let frame: LanyardSocketFrame;
        try {
          frame = JSON.parse(String(event.data)) as LanyardSocketFrame;
        } catch {
          return;
        }

        if (frame.op === 1 && frame.d?.heartbeat_interval) {
          ws?.send(
            JSON.stringify({
              op: 2,
              d: { subscribe_to_id: DISCORD_USER_ID },
            })
          );
          clearHeartbeat();
          heartbeatTimer = setInterval(() => {
            if (ws?.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ op: 3 }));
            }
          }, frame.d.heartbeat_interval);
          return;
        }

        if (
          frame.op === 0 &&
          (frame.t === "INIT_STATE" || frame.t === "PRESENCE_UPDATE") &&
          frame.d
        ) {
          setPresence(frame.d as LanyardPresenceData);
        }
      };

      ws.onclose = () => {
        clearHeartbeat();
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 5000);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      controller.abort();
      clearHeartbeat();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, []);

  return presence;
}
