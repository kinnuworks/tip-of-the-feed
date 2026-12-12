import { NextResponse } from "next/server";
import { whereElse } from "@/lib/searches";

export const maxDuration = 60;

// The same moment wherever else it was posted: the matched picture becomes the reference image,
// and Oriane finds near-identical frames on TikTok, Instagram and YouTube. Oldest first.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "";
  const frame = u.searchParams.get("frame") ?? "";
  if (!/^cnt_[A-Za-z0-9]+$/.test(id) || !/^https:\/\/social-catalog-static\.oriane\.xyz\//.test(frame))
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  const copies = await whereElse(frame);
  return NextResponse.json({ copies, sourceId: id }, { headers: { "x-data-source": "oriane" } });
}
