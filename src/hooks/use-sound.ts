import { useCallback, useEffect, useRef } from "react";

let sharedAudioCtx: AudioContext | null = null;
const bufferCache = new Map<string, Promise<AudioBuffer | null>>();
let unlockListenerBound = false;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioContextClass) {
      return null;
    }

    sharedAudioCtx = new AudioContextClass();
  }

  if (!unlockListenerBound) {
    unlockListenerBound = true;
    const unlock = () => {
      if (sharedAudioCtx?.state === "suspended") {
        void sharedAudioCtx.resume();
      }
    };
    window.addEventListener("pointerdown", unlock, {
      passive: true,
      capture: true,
    });
    window.addEventListener("keydown", unlock, { capture: true });
  }

  return sharedAudioCtx;
}

function loadAudioBuffer(
  url: string,
  audioCtx: AudioContext
): Promise<AudioBuffer | null> {
  const existing = bufferCache.get(url);
  if (existing) return existing;

  const promise = fetch(url)
    .then((res) => res.arrayBuffer())
    .then((data) => audioCtx.decodeAudioData(data))
    .catch((err) => {
      bufferCache.delete(url);
      console.log(`Failed to load sound from ${url}:`, err);
      return null;
    });

  bufferCache.set(url, promise);
  return promise;
}

/**
 * Custom React hook to load and play a sound from a given URL using the Web Audio API.
 */
export function useSound(url: string) {
  const bufferRef = useRef<AudioBuffer | null>(null);

  useEffect(() => {
    if (!url) return;
    const audioCtx = getSharedAudioContext();
    if (!audioCtx) return;

    let active = true;
    void loadAudioBuffer(url, audioCtx).then((decoded) => {
      if (active) {
        bufferRef.current = decoded;
      }
    });

    return () => {
      active = false;
    };
  }, [url]);

  const play = useCallback(
    (volume: number = 1) => {
      if (!url) return;
      const audioCtx = getSharedAudioContext();
      if (!audioCtx) return;

      const trigger = (buffer: AudioBuffer) => {
        const source = audioCtx.createBufferSource();
        const gainNode = audioCtx.createGain();

        source.buffer = buffer;
        gainNode.gain.value = volume;

        source.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        source.start(0);
      };

      const startWithBuffer = (buffer: AudioBuffer | null) => {
        if (!buffer) return;
        if (audioCtx.state === "suspended") {
          void audioCtx.resume().then(() => trigger(buffer));
        } else {
          trigger(buffer);
        }
      };

      if (bufferRef.current) {
        startWithBuffer(bufferRef.current);
      } else {
        void loadAudioBuffer(url, audioCtx).then((decoded) => {
          bufferRef.current = decoded;
          startWithBuffer(decoded);
        });
      }
    },
    [url]
  );

  return play;
}
