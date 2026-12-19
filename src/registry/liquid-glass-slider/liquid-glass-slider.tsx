"use client";

import { cn } from "cn";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { LiquidGlassLens } from "@/registry/liquid-glass-webgpu/webgpu-lens";
import {
  parseCssColorRgba,
  type RgbaTuple,
} from "@/registry/liquid-glass-webgpu/webgpu-physics";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type LiquidGlassSliderSize = "sm" | "md" | "lg";

const SLIDER_SIZES: Record<
  LiquidGlassSliderSize,
  {
    sliderHeight: number;
    thumbWidth: number;
    thumbHeight: number;
    bezelWidth: number;
    glassThickness: number;
  }
> = {
  sm: {
    sliderHeight: 6,
    thumbWidth: 48,
    thumbHeight: 32,
    bezelWidth: 10,
    glassThickness: 56,
  },
  md: {
    sliderHeight: 14,
    thumbWidth: 90,
    thumbHeight: 60,
    bezelWidth: 16,
    glassThickness: 80,
  },
  lg: {
    sliderHeight: 18,
    thumbWidth: 112,
    thumbHeight: 74,
    bezelWidth: 20,
    glassThickness: 96,
  },
};

export interface LiquidGlassSliderProps {
  // ─────────────────────────────────────────────────────────────────────────
  // Value Control
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Current value of the slider (controlled mode).
   * If provided, the slider becomes controlled.
   */
  value?: number;

  /**
   * Default value of the slider (uncontrolled mode).
   * @default 10
   */
  defaultValue?: number;

  /**
   * Minimum value of the slider.
   * @default 0
   */
  min?: number;

  /**
   * Maximum value of the slider.
   * @default 100
   */
  max?: number;

  /**
   * Step size for value changes.
   * @default 1
   */
  step?: number;

  /**
   * Callback triggered when the slider value changes.
   */
  onChange?: (value: number) => void;

  /**
   * Callback triggered when dragging starts.
   */
  onDragStart?: () => void;

  /**
   * Callback triggered when dragging ends.
   */
  onDragEnd?: () => void;

  // ─────────────────────────────────────────────────────────────────────────
  // Appearance
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Additional CSS classes.
   */
  className?: string;

  /**
   * Size preset controlling track height and thumb dimensions.
   * @default "md"
   */
  size?: LiquidGlassSliderSize;

  /**
   * Width of the slider track in pixels.
   * @default 330
   */
  width?: number;

  /**
   * Color of the track fill (progress portion).
   * @default "#0377F7"
   */
  fillColor?: string;

  /**
   * Color of the track background.
   * @default "#89898F66"
   */
  trackColor?: string;

  /**
   * Color of the thumb when not pressed.
   * @default "rgba(255, 255, 255, 1)"
   */
  thumbColor?: string;

  /**
   * Whether the slider is disabled.
   * @default false
   */
  disabled?: boolean;

  // ─────────────────────────────────────────────────────────────────────────
  // Optical Parameters (Advanced)
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Blur level for the glass refraction effect.
   * @default 0
   */
  blur?: number;

  /**
   * Opacity of the specular highlight.
   * @default 0.4
   */
  specularOpacity?: number;

  /**
   * Saturation multiplier for the specular highlight.
   * @default 7
   */
  specularSaturation?: number;

  /**
   * Base refraction level (controls magnification intensity).
   * @default 1
   */
  refractionLevel?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A sleek liquid glass slider with iOS 26-inspired refraction effects.
 *
 * @example
 * ```tsx
 * <LiquidGlassSlider
 *   defaultValue={50}
 *   onChange={(value) => console.log("Value:", value)}
 * />
 * ```
 *
 * @example Custom colors
 * ```tsx
 * <LiquidGlassSlider
 *   fillColor="#22c55e"
 *   trackColor="#14532d44"
 * />
 * ```
 */
export const LiquidGlassSlider: React.FC<LiquidGlassSliderProps> = ({
  // Value Control
  value: controlledValue,
  defaultValue = 10,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  onDragStart,
  onDragEnd,
  // Appearance
  className,
  size = "md",
  width = 330,
  fillColor = "#0377F7",
  trackColor = "#89898F66",
  thumbColor = "rgba(255, 255, 255, 1)",
  disabled = false,
  // Optical Parameters
  blur = 0,
  specularOpacity = 0.4,
  specularSaturation = 7,
  refractionLevel = 1,
}) => {
  const isControlled = controlledValue !== undefined;
  const [gpuReady, setGpuReady] = useState(false);
  const [isPressed, setIsPressed] = useState(false);

  // ─────────────────────────────────────────────────────────────────────────
  // Dimensions
  // ─────────────────────────────────────────────────────────────────────────
  const { sliderHeight, thumbWidth, thumbHeight, bezelWidth } =
    SLIDER_SIZES[size];
  const thumbRadius = thumbHeight / 2;
  const SCALE_REST = 0.6;
  const SCALE_DRAG = 1;
  const thumbWidthRest = thumbWidth * SCALE_REST;

  // ─────────────────────────────────────────────────────────────────────────
  // Motion Values
  // ─────────────────────────────────────────────────────────────────────────
  const internalValue = useMotionValue(defaultValue);
  const pointerDown = useMotionValue(0);

  // Refs
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastEmittedRef = useRef<number>(
    isControlled && controlledValue !== undefined
      ? controlledValue
      : defaultValue
  );

  // Sync controlled value when not actively dragging (prevents fighting live drag)
  useEffect(() => {
    if (
      isControlled &&
      controlledValue !== undefined &&
      !isDraggingRef.current
    ) {
      internalValue.set(controlledValue);
      lastEmittedRef.current = controlledValue;
    }
  }, [controlledValue, isControlled, internalValue]);

  // ─────────────────────────────────────────────────────────────────────────
  // Derived Motion Values
  // ─────────────────────────────────────────────────────────────────────────
  const thumbRgba = useMemo<RgbaTuple>(() => {
    const parsed = parseCssColorRgba(thumbColor);
    const r = parsed ? parsed[0] : 1;
    const g = parsed ? parsed[1] : 1;
    const b = parsed ? parsed[2] : 1;
    const a = isPressed ? 0.08 : 0.94;
    return [r, g, b, a];
  }, [thumbColor, isPressed]);

  const isUp = useTransform((): number => (pointerDown.get() > 0.5 ? 1 : 0));

  const scaleSpring = useSpring(
    useTransform(isUp, [0, 1], [SCALE_REST, SCALE_DRAG]),
    { damping: 80, stiffness: 2000 }
  );

  const backgroundOpacity = useSpring(useTransform(isUp, [0, 1], [1, 0.1]), {
    damping: 80,
    stiffness: 2000,
  });

  const thumbFallbackBg = useTransform(backgroundOpacity, (op) =>
    gpuReady ? "transparent" : thumbColor.replace(/[\d.]+\)$/, `${op})`)
  );

  const fillWidth = useTransform(internalValue, (v) => {
    const percent = ((v - min) / (max - min)) * 100;
    return `${Math.max(0, Math.min(100, percent))}%`;
  });

  const thumbX = useTransform(internalValue, (v) => {
    const percent = (v - min) / (max - min);
    const range = width - thumbWidth + thumbWidthRest / 1.5;
    return percent * range - thumbWidthRest / 3;
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Pointer Interaction (zero-flicker pointer-capture drag)
  // ─────────────────────────────────────────────────────────────────────────
  const valueFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current?.getBoundingClientRect();
      if (!track) return null;
      const x0 = track.left + thumbWidthRest / 2;
      const x100 = track.right - thumbWidthRest / 2;
      const span = Math.max(1, x100 - x0);
      const ratio = Math.max(0, Math.min(1, (clientX - x0) / span));
      const raw = ratio * (max - min) + min;
      const stepped = Math.max(
        min,
        Math.min(max, Math.round(raw / step) * step)
      );
      return { raw, stepped };
    },
    [max, min, step, thumbWidthRest]
  );

  const commitPointerMove = useCallback(
    (clientX: number, snapRaw: boolean) => {
      const res = valueFromClientX(clientX);
      if (!res) return;
      internalValue.set(snapRaw ? res.stepped : res.raw);
      if (res.stepped !== lastEmittedRef.current) {
        lastEmittedRef.current = res.stepped;
        onChange?.(res.stepped);
      }
    },
    [internalValue, onChange, valueFromClientX]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.button !== 0) return;
      e.preventDefault();
      isDraggingRef.current = true;
      activePointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      pointerDown.set(1);
      setIsPressed(true);
      onDragStart?.();
      commitPointerMove(e.clientX, false);
    },
    [commitPointerMove, disabled, onDragStart, pointerDown]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (
        !isDraggingRef.current ||
        e.pointerId !== activePointerIdRef.current
      ) {
        return;
      }
      commitPointerMove(e.clientX, false);
    },
    [commitPointerMove]
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (
        !isDraggingRef.current ||
        e.pointerId !== activePointerIdRef.current
      ) {
        return;
      }
      isDraggingRef.current = false;
      activePointerIdRef.current = null;
      commitPointerMove(e.clientX, true);
      pointerDown.set(0);
      setIsPressed(false);
      onDragEnd?.();
    },
    [commitPointerMove, onDragEnd, pointerDown]
  );

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div
      className={cn(
        "relative touch-none select-none",
        disabled && "pointer-events-none opacity-50",
        className
      )}
      style={{
        width,
        height: thumbHeight,
        cursor: disabled ? "not-allowed" : "pointer",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
    >
      {/* Track */}
      <div
        ref={trackRef}
        style={{
          width,
          height: sliderHeight,
          left: 0,
          top: (thumbHeight - sliderHeight) / 2,
          backgroundColor: trackColor,
          borderRadius: sliderHeight / 2,
          position: "absolute",
        }}
      >
        {/* Fill */}
        <div className="h-full w-full overflow-hidden rounded-full">
          <motion.div
            style={{
              height: sliderHeight,
              width: fillWidth,
              borderRadius: sliderHeight / 2,
              backgroundColor: fillColor,
            }}
          />
        </div>
      </div>

      {/* Thumb */}
      <motion.div
        ref={thumbRef}
        className="pointer-events-none absolute isolate"
        style={{
          height: thumbHeight,
          width: thumbWidth,
          top: 0,
          x: thumbX,
          borderRadius: thumbRadius,
          scale: scaleSpring,
          backgroundColor: thumbFallbackBg,
          boxShadow: gpuReady ? "none" : "0 3px 14px rgba(0,0,0,0.1)",
        }}
      >
        <LiquidGlassLens
          hostRef={thumbRef}
          material="clear"
          tintColor={thumbRgba}
          radius="capsule"
          blur={Math.max(blur, isPressed ? 0.08 : 0.25)}
          refractionLevel={refractionLevel * (isPressed ? 1.15 : 0.55)}
          specularOpacity={specularOpacity}
          specularSaturation={specularSaturation}
          pressAmount={isPressed ? 1 : 0}
          pad={Math.round(bezelWidth + 12)}
          live={isPressed}
          adaptive={false}
          onReadyChange={setGpuReady}
        />
      </motion.div>
    </div>
  );
};

export default LiquidGlassSlider;
