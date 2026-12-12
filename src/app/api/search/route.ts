import { NextResponse } from "next/server";
import { createImageAsset, searchContents } from "@/lib/oriane";
import { merge, textSearch } from "@/lib/searches";

export const maxDuration = 60;

// Text: one description, two ways of looking inside videos, both live on Oriane:
// what was shown (frame-level visual similarity) and what was said (transcripts).
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");
  if (q.length < 3) return NextResponse.json({ error: "Describe the video in a few words." }, { status: 400 });
  try {
    return NextResponse.json(await textSearch(q), { headers: { "x-data-source": "oriane" } });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 502 });
  }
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
