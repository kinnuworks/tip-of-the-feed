import { NextResponse } from "next/server";
import { createTextAsset, createImageAsset, searchContents } from "@/lib/oriane";
import { keyWords, namedPlatforms } from "@/lib/words";
import type { Post } from "@/lib/types";

export const maxDuration = 60;

export type Hit = Post & { matched: ("shown" | "said")[] };

// The spoken-word pass is a bonus: it never holds up the visual result by more than a few seconds.
function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

function merge(lists: [Post[], "shown" | "said"][]): Hit[] {
  const byId = new Map<string, Hit>();
  for (const [posts, how] of lists)
    for (const p of posts) {
      const prev = byId.get(p.id);
      if (prev) {
        if (!prev.matched.includes(how)) prev.matched.push(how);
      } else byId.set(p.id, { ...p, matched: [how] });
    }
  return [...byId.values()].sort((a, b) => b.matched.length - a.matched.length);
}

// Text: one description, two ways of looking inside videos, both live on Oriane:
// what was shown (frame-level visual similarity) and what was said (transcripts).
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (q.length < 3) return NextResponse.json({ error: "Describe the video in a few words." }, { status: 400 });
  const platforms = namedPlatforms(q);
  const narrow = platforms.length ? { platform: { includes: platforms } } : {};
  const words = keyWords(q);

  const assetId = await createTextAsset(q);
  const [shown, said] = await Promise.allSettled([
    searchContents(
      { ...narrow, visualSimilarity: { includes: { values: [{ assetId, minScore: 0.2 }] } } },
      { limit: 6, sort: "visualSimilarity" },
    ),
    // "Said" only counts when the words are spoken in a video that also looks like the description,
    // so a stray transcript match on common words never shows up as a result.
    words.length >= 2
      ? within(searchContents(
          {
            ...narrow,
            transcript: { includesFuzzy: { values: words.slice(0, 2) }, operator: "or" },
            visualSimilarity: { includes: { values: [{ assetId, minScore: 0.2 }] } },
          },
          { limit: 4, sort: "visualSimilarity" },
        ), 9000, { posts: [] as Post[], total: 0, credits: 0 })
      : Promise.resolve({ posts: [] as Post[], total: 0, credits: 0 }),
  ]);
  if (shown.status === "rejected" && said.status === "rejected")
    return NextResponse.json({ error: String(shown.reason) }, { status: 502 });

  const posts = merge([
    [shown.status === "fulfilled" ? shown.value.posts : [], "shown"],
    [said.status === "fulfilled" ? said.value.posts : [], "said"],
  ]);
  return NextResponse.json(
    { query: q, assetId, words, platforms, posts, searched: shown.status === "fulfilled" ? shown.value.total : null },
    { headers: { "x-data-source": "oriane" } },
  );
}

// Screenshot: the frame someone saved, matched against every indexed frame.
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Drop an image." }, { status: 400 });
  if (file.size > 8 * 1024 * 1024) return NextResponse.json({ error: "That image is over 8 MB." }, { status: 413 });
  const type: "image/png" | "image/webp" | "image/jpeg" =
    file.type === "image/png" ? "image/png" : file.type === "image/webp" ? "image/webp" : "image/jpeg";
  const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const assetId = await createImageAsset({ base64: b64, mimeType: type });
  const shown = await searchContents(
    { visualSimilarity: { includes: { values: [{ assetId, minScore: 0.3 }] } } },
    { limit: 6, sort: "visualSimilarity" },
  );
  return NextResponse.json(
    { query: "your screenshot", assetId, words: [], platforms: [], posts: merge([[shown.posts, "shown"]]), searched: shown.total },
    { headers: { "x-data-source": "oriane" } },
  );
}
