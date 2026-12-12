// One real social post, as Oriane returns it, mapped to the fields the rules require:
// creator, platform, views and date. Nothing here is ever filled with made-up values.
export type Platform = "tiktok" | "instagram" | "youtube" | "x" | "facebook" | "other";

export interface Post {
  id: string;
  platform: Platform;
  url: string;
  creator: { handle: string; name?: string; avatarUrl?: string };
  caption: string;
  views: number | null;
  likes?: number | null;
  postedAt: string | null; // ISO date
  thumbnailUrl?: string;
  videoUrl?: string;
  score?: number; // search relevance from Oriane, when it gives one
}
