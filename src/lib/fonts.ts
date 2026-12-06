import { GeistMono } from "geist/font/mono";
import localFont from "next/font/local";

// Self-hosted to avoid flaky Google Fonts build-time CSS parsing in next/font/google
export const fontSans = localFont({
  src: "../assets/fonts/ibm-plex-sans-latin.woff2",
  weight: "100 700",
  display: "swap",
  variable: "--font-sans",
  fallback: ["system-ui", "sans-serif"],
});

export const fontMono = GeistMono;
