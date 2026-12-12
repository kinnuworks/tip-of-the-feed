"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Post } from "@/lib/types";
import { compactNumber, shortDate, PLATFORM_LABEL } from "@/lib/format";
import { PostCard } from "./PostCard";

type Hit = Post & { matched: ("shown" | "said")[] };
interface SearchResult { query: string; assetId: string; words: string[]; posts: Hit[]; searched: number | null }
interface Moment { frameUrl: string; seconds: number; score: number; said: string | null; onScreen: string[]; durationSeconds: number | null }

const EXAMPLES = [
  "dog opening the fridge to steal food",
  "cat knocking a glass off the table",
  "guy making a giant croissant",
];

function subscribeShelf(cb: () => void) {
  window.addEventListener("found-shelf", cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener("found-shelf", cb); window.removeEventListener("storage", cb); };
}

function clock(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

type SpeechCtor = new () => {
  lang: string; interimResults: boolean; start(): void; stop(): void;
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null; onend: (() => void) | null;
};

export function Finder() {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<null | string>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [pick, setPick] = useState(0);
  const [moment, setMoment] = useState<Moment | null | "loading">(null);
  const [showOthers, setShowOthers] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [copies, setCopies] = useState<Post[] | null | "loading">(null);
  const [listening, setListening] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const shelfRaw = useSyncExternalStore(subscribeShelf, () => localStorage.getItem("found-shelf") ?? "[]", () => "[]");
  const shelf = useMemo<Post[]>(() => {
    try { return JSON.parse(shelfRaw); } catch { return []; }
  }, [shelfRaw]);

  const best = result?.posts[pick] ?? null;

  const loadMoment = useCallback(async (post: Hit, assetId: string) => {
    setMoment("loading");
    const r = await fetch(`/api/moment?id=${post.id}&asset=${assetId}`);
    const j = await r.json();
    setMoment(r.ok ? j.moment : null);
  }, []);

  const reset = () => { setError(null); setResult(null); setPick(0); setMoment(null); setShowOthers(false); setConfirmed(false); setCopies(null); };

  async function run(fetcher: () => Promise<Response>, label: string) {
    reset();
    setBusy(label);
    try {
      const r = await fetcher();
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Search failed");
      if (!j.posts.length) throw new Error("Nothing matched. Try describing what you saw in different words.");
      setResult(j);
      void loadMoment(j.posts[0], j.assetId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const searchText = (text: string) => {
    if (text.trim().length < 3) return;
    setQ(text);
    void run(() => fetch(`/api/search?q=${encodeURIComponent(text.trim())}`), "Looking inside videos frame by frame");
  };

  const searchImage = (file: File) => {
    const fd = new FormData();
    fd.append("image", file);
    setQ("");
    void run(() => fetch("/api/search", { method: "POST", body: fd }), "Matching your screenshot against every frame");
  };

  const choose = (i: number) => {
    if (!result) return;
    setPick(i); setShowOthers(false); setConfirmed(false); setCopies(null);
    void loadMoment(result.posts[i], result.assetId);
  };

  async function confirm() {
    if (!best) return;
    setConfirmed(true);
    const next = [best, ...shelf.filter((p) => p.id !== best.id)].slice(0, 12);
    localStorage.setItem("found-shelf", JSON.stringify(next));
    window.dispatchEvent(new Event("found-shelf"));
    const frame = best.thumbnailUrl;
    if (!frame) { setCopies([]); return; }
    setCopies("loading");
    const r = await fetch(`/api/where-else?id=${best.id}&frame=${encodeURIComponent(frame)}`);
    const j = await r.json();
    setCopies(r.ok ? j.copies : []);
  }

  function listen() {
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) { setError("Voice search needs Chrome or Safari."); return; }
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (e) => searchText(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  }

  const copiesList = Array.isArray(copies) ? copies : [];
  const platformsSeen = new Set(copiesList.map((c) => c.platform));
  const totalViews = copiesList.reduce((n, c) => n + (c.views ?? 0), 0);
  const first = copiesList[0];

  return (
    <div className="flex flex-col gap-8">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => { e.preventDefault(); searchText(q); }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) searchImage(f); }}
      >
        <div className="flex gap-2">
          <input
            type="search"
            aria-label="What do you remember?"
            placeholder="What do you remember? e.g. a dog opening the fridge"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-4 py-3 text-lg outline-none focus:border-neutral-900"
          />
          <button type="button" onClick={listen} aria-label="Say it" className="rounded-xl border border-neutral-300 bg-white px-4">
            {listening ? "Listening…" : "Say it"}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="rounded-xl border border-neutral-300 bg-white px-4">
            Screenshot
          </button>
          <button type="submit" className="rounded-xl bg-neutral-900 px-5 text-white">Find it</button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) searchImage(f); e.target.value = ""; }} />
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="text-neutral-500">Try:</span>
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => searchText(ex)} className="rounded-full border border-neutral-300 bg-white px-3 py-1">
              {ex}
            </button>
          ))}
        </div>
      </form>

      {busy ? <p role="status" className="text-neutral-600">{busy}…</p> : null}
      {error ? <p role="alert" className="text-red-700">{error}</p> : null}

      {result && best ? (
        <section className="flex flex-col gap-4" data-testid="best-match">
          <h2 className="text-2xl font-semibold">
            {moment && moment !== "loading" ? `Found it. The moment you remember is at ${clock(moment.seconds)}.` : "Is this it?"}
          </h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {best.matched.includes("shown") ? <span className="rounded-full bg-neutral-100 px-2 py-0.5">matched what was shown</span> : null}
            {best.matched.includes("said") ? <span className="rounded-full bg-neutral-100 px-2 py-0.5">matched what was said</span> : null}
          </div>
          <PostCard post={best} size="lg" />
          {moment === "loading" ? <p className="text-sm text-neutral-500">Finding the moment inside the video…</p> : null}
          {moment && moment !== "loading" ? (
            <figure className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:flex-row" data-testid="moment">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={moment.frameUrl} alt={`Frame at ${clock(moment.seconds)}`} className="w-full rounded-xl sm:w-48" referrerPolicy="no-referrer" />
              <figcaption className="flex flex-col gap-2 text-sm">
                <span className="font-medium">{clock(moment.seconds)}{moment.durationSeconds ? ` of ${clock(moment.durationSeconds)}` : ""}</span>
                {moment.said ? <q className="text-neutral-800">{moment.said}</q> : null}
                {moment.onScreen.length ? <span className="text-neutral-600">On screen: {moment.onScreen.join(" · ")}</span> : null}
              </figcaption>
            </figure>
          ) : null}
          {!confirmed ? (
            <div className="flex gap-2">
              <button onClick={confirm} className="rounded-xl bg-neutral-900 px-4 py-2 text-white">Yes, that&apos;s it</button>
              {result.posts.length > 1 ? (
                <button onClick={() => setShowOthers((v) => !v)} className="rounded-xl border border-neutral-300 bg-white px-4 py-2">
                  Not it, show me others
                </button>
              ) : null}
            </div>
          ) : null}
          {showOthers ? (
            <ul className="flex flex-col gap-2">
              {result.posts.map((p, i) => i === pick ? null : (
                <li key={p.id}>
                  <button onClick={() => choose(i)} className="w-full text-left"><PostCard post={p} /></button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {confirmed ? (
        <section className="flex flex-col gap-3" data-testid="where-else">
          <h2 className="text-xl font-semibold">Where else it lives</h2>
          {copies === "loading" ? <p className="text-sm text-neutral-500">Checking TikTok, Instagram and YouTube for the same moment…</p> : null}
          {Array.isArray(copies) && copies.length ? (
            <>
              <p className="text-neutral-700">
                {compactNumber(totalViews)} views across {platformsSeen.size} platform{platformsSeen.size === 1 ? "" : "s"}.
                {first ? ` First posted by @${first.creator.handle} on ${PLATFORM_LABEL[first.platform]}, ${shortDate(first.postedAt)}.` : ""}
              </p>
              <ol className="flex flex-col gap-2">
                {copies.map((c, i) => (
                  <li key={c.id}><PostCard post={c} badge={i === 0 ? "Posted first" : undefined} /></li>
                ))}
              </ol>
            </>
          ) : null}
          {Array.isArray(copies) && !copies.length ? <p className="text-sm text-neutral-500">No other copies found in the index.</p> : null}
        </section>
      ) : null}

      <section className="flex flex-col gap-2" data-testid="found-shelf">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Found, so you never lose it again</h2>
        {shelf.length ? (
          <ul className="flex gap-3 overflow-x-auto">
            {shelf.map((p) => (
              <li key={p.id} className="w-28 shrink-0 text-xs">
                <a href={p.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.thumbnailUrl ? <img src={p.thumbnailUrl} alt="" className="aspect-[9/16] w-full rounded-lg object-cover" referrerPolicy="no-referrer" /> : null}
                  <span className="block truncate">@{p.creator.handle}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-neutral-500">Videos you find land here.</p>}
      </section>
    </div>
  );
}
