import { NextResponse } from "next/server";
import { findMoment } from "@/lib/oriane";

export const maxDuration = 30;

export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "";
  const asset = u.searchParams.get("asset") ?? "";
  if (!/^cnt_[A-Za-z0-9]+$/.test(id) || !/^ast_[A-Za-z0-9]+$/.test(asset))
    return NextResponse.json({ error: "bad id" }, { status: 400 });
  const moment = await findMoment(id, asset);
  return NextResponse.json({ moment }, { headers: { "x-data-source": "oriane" } });
}
