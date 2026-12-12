import "server-only";
import type { Post } from "./types";
import { toPlatform } from "./format";

// Server-side client for Oriane's REST API (https://connect.oriane.xyz/rest/docs).
// The key never reaches the browser. Every failure throws: there is no fallback data.
const BASE = "https://connect.oriane.xyz";

function key(): string {
  const k = process.env.ORIANE_API_KEY;
  if (!k) throw new Error("ORIANE_API_KEY is not set");
  return k;
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const send = () =>
    fetch(BASE + path, {
      method: "POST",
      headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  // Oriane now and then answers a 5xx or drops the connection; one quick retry covers it.
  let res = await send().catch(() => null);
  if (!res || res.status >= 500 || res.status === 429) {
    await new Promise((r) => setTimeout(r, 700));
    res = await send();
  }
  if (!res.ok && res.status !== 206) {
    const text = await res.text();
    throw new Error(`Oriane ${path} answered ${res.status}: ${text.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

export async function createTextAsset(text: string): Promise<string> {
  const r = await call<{ data: { id: string } }>("/rest/assets", { type: "text", text: text.slice(0, 300) });
  return r.data.id;
}

export async function createImageAsset(
  src: { url: string } | { base64: string; mimeType: "image/jpeg" | "image/png" | "image/webp" },
): Promise<string> {
  const image =
    "url" in src
      ? { type: "url", url: src.url }
      : { type: "base64", mediaType: src.mimeType, base64: src.base64, filename: "screenshot" };
  const r = await call<{ data: { id: string } }>("/rest/assets", { type: "image", image });
  return r.data.id;
}

interface RawContent {
  id: string;
  platform: string;
  platformId: string;
  profileHandle: string;
  profileDisplayName?: string | null;
  profilePictureUrl?: string | null;
  title?: string | null;
  caption?: string | null;
  thumbnailMediaUrl?: string | null;
  publishedAt?: string | null;
  viewsCount?: number | null;
  likesCount?: number | null;
  platformType?: string | null;
}

interface SearchResponse {
  data: { results: RawContent[] };
  metadata: { pagination?: { totalCount?: number }; creditsConsumed?: number };
}

// Oriane gives no post link, so build the public one from the platform's own id.
export function postUrl(c: Pick<RawContent, "platform" | "platformId" | "profileHandle" | "platformType">): string {
  const p = toPlatform(c.platform);
  if (p === "tiktok") return `https://www.tiktok.com/@${c.profileHandle}/video/${c.platformId}`;
  if (p === "instagram") return `https://www.instagram.com/reel/${c.platformId}/`;
  if (p === "youtube")
    return c.platformType === "short"
      ? `https://www.youtube.com/shorts/${c.platformId}`
      : `https://www.youtube.com/watch?v=${c.platformId}`;
  return `https://www.oriane.xyz/`;
}

export function toPost(c: RawContent, score?: number): Post {
  return {
    id: c.id,
    platform: toPlatform(c.platform),
    url: postUrl(c),
    creator: {
      handle: c.profileHandle,
      name: c.profileDisplayName ?? undefined,
      avatarUrl: c.profilePictureUrl ?? undefined,
    },
    caption: (c.caption || c.title || "").trim(),
    views: c.viewsCount ?? null,
    likes: c.likesCount ?? null,
    postedAt: c.publishedAt ?? null,
    thumbnailUrl: c.thumbnailMediaUrl ?? undefined,
    score,
  };
}

type Filters = Record<string, unknown>;

export async function searchContents(
  filters: Filters,
  opts: { limit?: number; sort?: string; queries?: unknown[] } = {},
): Promise<{ posts: Post[]; total: number | null; credits: number | null }> {
  const params = new URLSearchParams({
    limit: String(opts.limit ?? 8),
    projection: "basic",
    sort: opts.sort ?? "viewsCount",
  });
  // Every post we show must carry its view count (the event's rule), so ask only for posts that have one.
  const body: Record<string, unknown> = { operator: "and", filters: { ...filters, viewsCount: { min: 1 } } };
  if (opts.queries) body.queries = opts.queries;
  const r = await call<SearchResponse>(`/rest/contents/search?${params}`, body);
  return {
    posts: r.data.results.map((c) => toPost(c)),
    total: r.metadata.pagination?.totalCount ?? null,
    credits: r.metadata.creditsConsumed ?? null,
  };
}

export interface Moment {
  frameUrl: string;
  seconds: number;
  score: number;
  said: string | null;
  onScreen: string[];
  durationSeconds: number | null;
  // Every indexed frame of the video, in time order, each scored against the description.
  frames: { url: string; seconds: number; score: number }[];
}

interface FullMedia {
  duration?: number | null;
  frames?: { url: string; timestampSeconds: number; visualSimilarityScore?: number | null; onScreenTextRegions?: { text: string }[] }[];
  transcriptChunks?: { startSeconds: number; endSeconds: number; text: string }[];
}

// The moment inside one video that best matches what the person remembers: Oriane scores every
// indexed frame against the description, and we pair the best frame with what was being said then.
export async function findMoment(contentId: string, assetId: string): Promise<Moment | null> {
  const params = new URLSearchParams({ limit: "1", projection: "full", sort: "visualSimilarity" });
  const r = await call<{ data: { results: (RawContent & { media?: FullMedia[] })[] } }>(
    `/rest/contents/search?${params}`,
    {
      operator: "and",
      filters: {
        id: { includes: [contentId] },
        visualSimilarity: { includes: { values: [{ assetId, minScore: 0 }] } },
      },
    },
  );
  const media = r.data.results[0]?.media?.[0];
  const frames = (media?.frames ?? []).filter((f) => typeof f.visualSimilarityScore === "number");
  if (!frames.length) return null;
  const best = frames.reduce((a, b) => ((b.visualSimilarityScore ?? 0) > (a.visualSimilarityScore ?? 0) ? b : a));
  // Skip sound tags like *music* and one- or two-word fillers ("Yeah."): they say nothing about the moment.
  const chunks = (media?.transcriptChunks ?? []).filter(
    (c) => !/^\*.*\*$/.test(c.text.trim()) && c.text.trim().split(/\s+/).length >= 3,
  );
  const near =
    chunks.find((c) => best.timestampSeconds >= c.startSeconds - 1 && best.timestampSeconds <= c.endSeconds + 1) ??
    chunks.reduce<(typeof chunks)[number] | null>(
      (acc, c) => (!acc || Math.abs(c.startSeconds - best.timestampSeconds) < Math.abs(acc.startSeconds - best.timestampSeconds) ? c : acc),
      null,
    );
  return {
    frameUrl: best.url,
    seconds: best.timestampSeconds,
    score: best.visualSimilarityScore ?? 0,
    said: near ? near.text.trim() : null,
    onScreen: (best.onScreenTextRegions ?? []).map((t) => t.text).filter(Boolean),
    durationSeconds: media?.duration ?? null,
    frames: frames
      .map((f) => ({ url: f.url, seconds: f.timestampSeconds, score: f.visualSimilarityScore ?? 0 }))
      .sort((a, b) => a.seconds - b.seconds),
  };
}
