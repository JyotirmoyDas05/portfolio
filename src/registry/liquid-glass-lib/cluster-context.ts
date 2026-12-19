"use client";

import { createContext, useContext } from "react";

export type ClusterMemberMaterial = "clear" | "tinted";

export type ClusterMemberLive = {
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  scaleX: number;
  scaleY: number;
  press: number;
  hover: number;
  glowX: number;
  glowY: number;
  glowO: number;
  moving: boolean;
  active: boolean;
  material: ClusterMemberMaterial;
  tint: number;
  color: string | null;
  melt?: boolean;
};

export type ClusterMemberRegistration = {
  id: string;
  clusterKey?: string;
  el: HTMLElement;
  readLive: () => ClusterMemberLive;
  setClustered: (clustered: boolean) => void;
};

export type LiquidGlassGroupContextValue = {
  register: (member: ClusterMemberRegistration) => () => void;
  notifyMove: () => void;
  notifyGeometryChange: () => void;
};

export const LiquidGlassGroupContext =
  createContext<LiquidGlassGroupContextValue | null>(null);

export function useLiquidGlassGroup(): LiquidGlassGroupContextValue | null {
  return useContext(LiquidGlassGroupContext);
}
