import "server-only";
import { cacheLife } from "next/cache";
import { createImageAsset, createTextAsset, findMoment, searchContents } from "./oriane";
import { keyWords, namedPlatforms } from "./words";
import type { Post } from "./types";

// Each search's live Oriane answer is kept for an hour, so a repeat of the same description
// answers at once. Nothing here is invented: a miss always goes to Oriane.

export type Hit = Post & { matched: ("shown" | "said")[] };

function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

export function merge(lists: [Post[], "shown" | "said"][]): Hit[] {
  const byId = new Map<string, Hit>();
  for (const [posts, how] of lists)
    for (const p of posts) {
      const prev = byId.get(p.id);
      if (prev) {
        if (!prev.matched.includes(how)) prev.matched.push(how);
      } else byId.set(p.id, { ...p, matched: [how] });
    }
  // Oriane's visual ranking stays in charge: what looks most like the description comes first,
  // and posts found only through what was said come after.
  return [...byId.values()];
}

export async function textSearch(q: string) {
  "use cache";
  cacheLife("hours");
  const platforms = namedPlatforms(q);
  const narrow = platforms.length ? { platform: { includes: platforms } } : {};
  const words = keyWords(q);
  const assetId = await createTextAsset(q);
  const empty = { posts: [] as Post[], total: 0, credits: 0 };
  const [shown, said] = await Promise.allSettled([
    searchContents(
      { ...narrow, visualSimilarity: { includes: { values: [{ assetId, minScore: 0.2 }] } } },
      { limit: 6, sort: "visualSimilarity" },
    ),
    // "Said" only counts when the words are spoken in a video that also looks like the description,
    // so a stray transcript match on common words never shows up as a result. It never holds up
    // the visual result by more than a few seconds.
    words.length >= 2
      ? within(
          searchContents(
            {
              ...narrow,
              transcript: { includesFuzzy: { values: words.slice(0, 2) }, operator: "or" },
              visualSimilarity: { includes: { values: [{ assetId, minScore: 0.2 }] } },
            },
            { limit: 4, sort: "visualSimilarity" },
          ),
          9000,
          empty,
        )
      : Promise.resolve(empty),
  ]);
  if (shown.status === "rejected") throw shown.reason;
  const posts = merge([
    [shown.value.posts, "shown"],
    [said.status === "fulfilled" ? said.value.posts : [], "said"],
  ]);
  return { query: q, assetId, words, platforms, posts, searched: shown.value.total };
}

export async function momentFor(id: string, assetId: string) {
  "use cache";
  cacheLife("hours");
  return findMoment(id, assetId);
}

export async function whereElse(frame: string) {
  "use cache";
  cacheLife("hours");
  const assetId = await createImageAsset({ url: frame });
  const { posts } = await searchContents(
    { visualSimilarity: { includes: { values: [{ assetId, minScore: 0.7 }] } } },
    // Only the closest few: further down the ranking it turns into lookalikes, not the same clip.
    { limit: 4, sort: "visualSimilarity" },
  );
  return posts.sort((a, b) => (a.postedAt ?? "").localeCompare(b.postedAt ?? ""));
}
