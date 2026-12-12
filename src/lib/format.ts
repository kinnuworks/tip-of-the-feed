import type { Platform } from "./types";

export function compactNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "views not reported";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "date not reported";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "date not reported";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export const PLATFORM_LABEL: Record<Platform, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  youtube: "YouTube",
  x: "X",
  facebook: "Facebook",
  other: "Web",
};

export function toPlatform(raw: unknown): Platform {
  const s = String(raw ?? "").toLowerCase();
  if (s.includes("tiktok")) return "tiktok";
  if (s.includes("insta")) return "instagram";
  if (s.includes("youtu")) return "youtube";
  if (s === "x" || s.includes("twitter")) return "x";
  if (s.includes("facebook") || s === "fb") return "facebook";
  return "other";
}
