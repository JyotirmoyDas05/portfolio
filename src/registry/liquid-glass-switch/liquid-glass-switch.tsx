"use client";

import { cn } from "cn";
import {
  mix,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useSound } from "@/hooks/use-sound";
import { LiquidGlassLens } from "@/registry/liquid-glass-webgpu/webgpu-lens";
import {
  parseCssColorRgba,
  type RgbaTuple,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

/**
 * Props for the LiquidGlassSwitch component.
 */
export interface LiquidGlassSwitchProps {
  /**
   * Controlled checked state of the switch.
   */
  checked?: boolean;

  /**
   * Initial state of the switch when uncontrolled.
   * @default false
   */
  defaultChecked?: boolean;

  /**
   * Callback triggered when the switch state changes.
   */
  onChange?: (checked: boolean) => void;

  /**
   * Whether to play the toggle sound effect.
   * @default true
   */
  soundEnabled?: boolean;

  /**
   * Whether to show a toast notification when switched on.
   * @default false
   */
  toastEnabled?: boolean;

  /**
   * Custom message to display in the toast notification.
   * @default "Enabled"
   */
  toastMessage?: string;

  /**
   * Whether the switch is disabled.
   * @default false
   */
  disabled?: boolean;

  /**
   * Additional CSS classes to apply to the switch.
   */
  className?: string;

  /**
   * Color of the thumb/handle when not pressed.
   * @default "rgba(255, 255, 255, 1)"
   */
  thumbColor?: string;

  /**
   * Background color of the track when OFF.
   * @default "#94949F77"
   */
  trackColorOff?: string;

  /**
   * Background color of the track when ON.
   * @default "#3BBF4EEE"
   */
  trackColorOn?: string;

  /**
   * Blur level for the glass refraction effect.
   * @default 0.2
   */
  blur?: number;

  /**
   * Opacity of the specular highlight.
   * @default 0.5
   */
  specularOpacity?: number;

  /**
   * Saturation multiplier for the specular highlight.
   * @default 6
   */
  specularSaturation?: number;

  /**
   * Base refraction level (controls magnification intensity).
   * @default 1
   */
  refractionLevel?: number;
}

/**
 * An iOS 26-inspired liquid glass switch with WebGPU/WebGL2 optical refraction.
 */
export const LiquidGlassSwitch: React.FC<LiquidGlassSwitchProps> = ({
  checked: controlledChecked,
  defaultChecked = false,
  onChange,
  soundEnabled = true,
  toastEnabled = false,
  toastMessage = "Enabled",
  disabled = false,
  className,
  thumbColor = "rgba(255, 255, 255, 1)",
  trackColorOff = "#94949F77",
  trackColorOn = "#3BBF4EEE",
  blur = 0.2,
  specularOpacity = 0.5,
  specularSaturation = 6,
  refractionLevel = 1,
}) => {
  const isControlled = controlledChecked !== undefined;
  const [isCheckedState, setIsCheckedState] = useState(
    controlledChecked ?? defaultChecked
  );
  const [gpuReady, setGpuReady] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const animTimerRef = useRef<number | null>(null);
  const thumbRef = useRef<HTMLDivElement>(null);

  const pulseLive = useCallback(() => {
    setIsAnimating(true);
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    animTimerRef.current = window.setTimeout(() => {
      setIsAnimating(false);
      animTimerRef.current = null;
    }, 360);
  }, []);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  const sliderHeight = 67;
  const sliderWidth = 160;
  const thumbWidth = 146;
  const thumbHeight = 92;
  const thumbRadius = thumbHeight / 2;
  const sliderRef = useRef<HTMLDivElement>(null);
  const xDragRatio = useMotionValue(0);
  const playUnlockSound = useSound("/audio/ui-sounds/unlock.wav");

  const THUMB_REST_SCALE = 0.65;
  const THUMB_ACTIVE_SCALE = 0.9;
  const THUMB_REST_OFFSET = ((1 - THUMB_REST_SCALE) * thumbWidth) / 2;
  const TRAVEL =
    sliderWidth - sliderHeight - (thumbWidth - thumbHeight) * THUMB_REST_SCALE;

  const checked = useMotionValue(
    (isControlled ? controlledChecked : defaultChecked) ? 1 : 0
  );
  const pointerDown = useMotionValue(0);
  const initialPointerX = useMotionValue(0);
  const active = useTransform(() => (pointerDown.get() > 0.5 ? 1 : 0));

  useEffect(() => {
    if (isControlled) {
      checked.set(controlledChecked ? 1 : 0);
    }
  }, [controlledChecked, isControlled, checked]);

  const handleStateChange = useCallback(
    (newChecked: boolean, wasChecked: boolean) => {
      if (newChecked === wasChecked) return;

      if (!isControlled) {
        checked.set(newChecked ? 1 : 0);
        setIsCheckedState(newChecked);
      }
      pulseLive();

      if (newChecked) {
        if (soundEnabled) {
          playUnlockSound();
        }
        if (toastEnabled) {
          toast.success(toastMessage);
        }
      }

      onChange?.(newChecked);
    },
    [
      isControlled,
      checked,
      soundEnabled,
      toastEnabled,
      toastMessage,
      onChange,
      playUnlockSound,
      pulseLive,
    ]
  );

  useEffect(() => {
    const onPointerUp = (e: MouseEvent | TouchEvent) => {
      if (disabled || pointerDown.get() < 0.5) return;
      pointerDown.set(0);
      setIsPressed(false);
      pulseLive();

      const x =
        e instanceof MouseEvent
          ? e.clientX
          : (e.changedTouches[0]?.clientX ?? 0);

      const distance = x - initialPointerX.get();
      if (Math.abs(distance) > 4) {
        const dragX = xDragRatio.get();
        const shouldBeChecked = dragX > 0.5;
        const wasChecked = checked.get() > 0.5;
        handleStateChange(shouldBeChecked, wasChecked);
      }
    };

    window.addEventListener("mouseup", onPointerUp);
    window.addEventListener("touchend", onPointerUp);
    return () => {
      window.removeEventListener("mouseup", onPointerUp);
      window.removeEventListener("touchend", onPointerUp);
    };
  }, [
    disabled,
    xDragRatio,
    checked,
    pointerDown,
    initialPointerX,
    handleStateChange,
    pulseLive,
  ]);

  const xRatio = useSpring(
    useTransform(() => {
      const c = checked.get();
      const dragRatio = xDragRatio.get();

      if (pointerDown.get() > 0.5) {
        return dragRatio;
      }
      return c ? 1 : 0;
    }),
    { damping: 80, stiffness: 1000 }
  );
  const backgroundOpacity = useSpring(
    useTransform(active, (v) => 1 - 0.9 * v),
    { damping: 80, stiffness: 2000 }
  );
  const thumbScale = useSpring(
    useTransform(
      active,
      (v) => THUMB_REST_SCALE + (THUMB_ACTIVE_SCALE - THUMB_REST_SCALE) * v
    ),
    { damping: 80, stiffness: 2000 }
  );
  const thumbRgba = useMemo<RgbaTuple>(() => {
    const parsed = parseCssColorRgba(thumbColor);
    const r = parsed ? parsed[0] : 1;
    const g = parsed ? parsed[1] : 1;
    const b = parsed ? parsed[2] : 1;
    return [r, g, b, isPressed ? 0.1 : 0.94];
  }, [thumbColor, isPressed]);
  const considerChecked = useTransform(() => {
    const x = xDragRatio.get();
    const c = checked.get();
    return pointerDown.get() ? (x > 0.5 ? 1 : 0) : c > 0.5 ? 1 : (0 as number);
  });

  const backgroundColor = useTransform(
    useSpring(considerChecked, { damping: 80, stiffness: 1000 }),
    mix(trackColorOff, trackColorOn)
  );

  const updateDragFromClientX = (clientX: number) => {
    const baseRatio = checked.get();
    const displacementX = clientX - initialPointerX.get();
    const ratio = baseRatio + displacementX / TRAVEL;
    const overflow = ratio < 0 ? -ratio : ratio > 1 ? ratio - 1 : 0;
    const overflowSign = ratio < 0 ? -1 : 1;
    const dampedOverflow = (overflowSign * overflow) / 22;
    xDragRatio.set(Math.min(1, Math.max(0, ratio)) + dampedOverflow);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (disabled || !sliderRef.current || pointerDown.get() < 0.5) return;
    e.stopPropagation();
    updateDragFromClientX(e.clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (disabled || !sliderRef.current || pointerDown.get() < 0.5) return;
    e.stopPropagation();
    updateDragFromClientX(e.touches[0].clientX);
  };

  const handleClick = (e: React.MouseEvent) => {
    if (disabled) return;
    const distance = e.clientX - initialPointerX.get();
    if (Math.abs(distance) < 4) {
      const wasChecked = checked.get() > 0.5;
      handleStateChange(!wasChecked, wasChecked);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      const wasChecked = checked.get() > 0.5;
      handleStateChange(!wasChecked, wasChecked);
    }
  };

  const thumbX = useTransform(() => xRatio.get() * TRAVEL);
  const thumbBgColor = useTransform(backgroundOpacity, (op) => {
    if (thumbColor.startsWith("rgba")) {
      return thumbColor.replace(/[\d.]+\)$/, `${op})`);
    }
    if (thumbColor.startsWith("rgb")) {
      return thumbColor.replace("rgb", "rgba").replace(")", `, ${op})`);
    }
    return `rgba(255, 255, 255, ${op})`;
  });
  const thumbBoxShadow = useTransform(() => {
    const isPressed = pointerDown.get() > 0.5;
    return (
      "0 4px 22px rgba(0,0,0,0.1)" +
      (isPressed
        ? ", inset 2px 7px 24px rgba(0,0,0,0.09), inset -2px -7px 24px rgba(255,255,255,0.09)"
        : "")
    );
  });

  return (
    <motion.div
      ref={sliderRef}
      role="switch"
      tabIndex={disabled ? -1 : 0}
      aria-checked={isControlled ? Boolean(controlledChecked) : isCheckedState}
      aria-disabled={disabled || undefined}
      className={cn(
        "touch-pan-y touch-none select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500",
        disabled && "pointer-events-none opacity-50",
        className
      )}
      style={{
        display: "inline-block",
        width: sliderWidth,
        height: sliderHeight,
        backgroundColor,
        borderRadius: sliderHeight / 2,
        position: "relative",
        cursor: disabled ? "not-allowed" : "pointer",
      }}
      onMouseMove={handleMouseMove}
      onTouchMove={handleTouchMove}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <motion.div
        ref={thumbRef}
        className="absolute isolate"
        onTouchStart={(e) => {
          if (disabled) return;
          e.stopPropagation();
          const pointerX = e.touches[0].clientX;
          pointerDown.set(1);
          setIsPressed(true);
          initialPointerX.set(pointerX);
        }}
        onMouseDown={(e) => {
          if (disabled) return;
          e.stopPropagation();
          pointerDown.set(1);
          setIsPressed(true);
          initialPointerX.set(e.clientX);
        }}
        style={{
          height: thumbHeight,
          width: thumbWidth,
          marginLeft:
            -THUMB_REST_OFFSET +
            (sliderHeight - thumbHeight * THUMB_REST_SCALE) / 2,
          x: thumbX,
          y: "-50%",
          borderRadius: thumbRadius,
          top: sliderHeight / 2,
          scale: thumbScale,
          backgroundColor: gpuReady ? "transparent" : thumbBgColor,
          boxShadow: gpuReady ? "none" : thumbBoxShadow,
        }}
      >
        <LiquidGlassLens
          hostRef={thumbRef}
          material="clear"
          tintColor={thumbRgba}
          radius="capsule"
          blur={Math.max(blur, isPressed ? 0.12 : 0.25)}
          refractionLevel={refractionLevel * (isPressed ? 1.15 : 0.55)}
          specularOpacity={specularOpacity}
          specularSaturation={specularSaturation}
          pressAmount={isPressed ? 1 : 0}
          pad={28}
          live={isPressed || isAnimating}
          adaptive={false}
          onReadyChange={setGpuReady}
        />
      </motion.div>
    </motion.div>
  );
};
