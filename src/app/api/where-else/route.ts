import { NextResponse } from "next/server";
import { createImageAsset, searchContents } from "@/lib/oriane";

export const maxDuration = 60;

// The same moment wherever else it was posted: the matched frame becomes the reference image,
// and Oriane finds near-identical frames on TikTok, Instagram and YouTube. Oldest first.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "";
  const frame = u.searchParams.get("frame") ?? "";
  if (!/^cnt_[A-Za-z0-9]+$/.test(id) || !/^https:\/\/social-catalog-static\.oriane\.xyz\//.test(frame))
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  const assetId = await createImageAsset({ url: frame });
  const { posts } = await searchContents(
    { visualSimilarity: { includes: { values: [{ assetId, minScore: 0.7 }] } } },
    // Only the closest few: further down the ranking it turns into lookalikes, not the same clip.
    { limit: 4, sort: "visualSimilarity" },
  );
  const copies = posts.sort((a, b) => (a.postedAt ?? "").localeCompare(b.postedAt ?? ""));
  return NextResponse.json({ copies, sourceId: id }, { headers: { "x-data-source": "oriane" } });
}
